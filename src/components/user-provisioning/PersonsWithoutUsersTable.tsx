/**
 * Persons Without Users Table
 *
 * Displays Persons without User accounts using DataTable with organization facet filter.
 */

"use client";
"use no memo";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  User,
  Mail,
  Building2,
  Briefcase,
  CheckCircle2,
  Copy,
  Check,
  Link2,
} from "lucide-react";
import { toast } from "sonner";

import type { PersonWithoutUserDTO } from "@/interface-adapters/controllers/user-provisioning.controller";
import { createUserForPersonAction } from "@/interface-adapters/controllers/user-provisioning.controller";
import { Button } from "@/components/ui/button";
import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  TableToolbar,
} from "@/components/ui/data-table";
import {
  TableFilterSelect,
  buildFacetOptions,
} from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useTableFilters } from "@/hooks/use-table-filters";
import { LinkPersonToUserDialog } from "./LinkPersonToUserDialog";

interface PersonsWithoutUsersTableProps {
  data: PersonWithoutUserDTO[];
}

interface UserCredentials {
  email: string;
  password: string;
  personName: string;
}

const NEW_USER_CREDS_STORAGE_KEY = "user-provisioning/new-user-creds";

export function PersonsWithoutUsersTable({
  data,
}: PersonsWithoutUsersTableProps) {
  const router = useRouter();
  const [isCreating, setIsCreating] = React.useState(false);
  const [selectedPerson, setSelectedPerson] =
    React.useState<PersonWithoutUserDTO | null>(null);
  const [personToLink, setPersonToLink] =
    React.useState<PersonWithoutUserDTO | null>(null);
  const [credentials, setCredentials] = React.useState<UserCredentials | null>(
    null,
  );
  const [copiedField, setCopiedField] = React.useState<
    "email" | "password" | "both" | null
  >(null);

  const filters = useTableFilters({
    initialFilters: { org: "all" },
    searchConfig: { debounceMs: 200 },
  });

  const orgOptions = React.useMemo(
    () => buildFacetOptions(data, (p) => p.orgUnit.name),
    [data],
  );

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return data.filter((person) => {
      if (
        filters.filters.org !== "all" &&
        person.orgUnit.name !== filters.filters.org
      ) {
        return false;
      }
      if (!term) return true;
      return [
        person.firstName,
        person.lastName,
        person.title ?? "",
        person.employeeId ?? "",
        person.email,
        person.orgUnit.name,
      ].some((v) => v.toLowerCase().includes(term));
    });
  }, [data, filters.debouncedSearchTerm, filters.filters.org]);

  React.useLayoutEffect(() => {
    const stored = sessionStorage.getItem(NEW_USER_CREDS_STORAGE_KEY);
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored) as UserCredentials;
      setCredentials(parsed);
    } catch {
      // Ignore malformed stored data
    } finally {
      sessionStorage.removeItem(NEW_USER_CREDS_STORAGE_KEY);
    }
  }, []);

  const handleLinkDialogClose = (linked: boolean) => {
    setPersonToLink(null);
    if (linked) {
      router.refresh();
    }
  };

  const handleCredentialsOpenChange = (open: boolean) => {
    if (!open) {
      setCredentials(null);
      sessionStorage.removeItem(NEW_USER_CREDS_STORAGE_KEY);
      router.refresh();
    }
  };

  const confirmCreateUser = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!selectedPerson) return;

    setIsCreating(true);
    try {
      const result = await createUserForPersonAction(selectedPerson.id);

      if (!result.success) {
        toast.error(result.error || "Failed to create user account");
        return;
      }

      const personName = `${selectedPerson.firstName} ${selectedPerson.lastName}`;
      const creds = {
        email: result.data.email,
        password: result.data.password,
        personName,
      };

      sessionStorage.setItem(NEW_USER_CREDS_STORAGE_KEY, JSON.stringify(creds));
      setSelectedPerson(null);
      setCredentials(creds);
      toast.success("User account created successfully!");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to create user account",
      );
    } finally {
      setIsCreating(false);
    }
  };

  const copyToClipboard = async (
    text: string,
    field: "email" | "password" | "both",
  ) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
    toast.success(
      `${field === "both" ? "Credentials" : field === "email" ? "Email" : "Password"} copied to clipboard`,
    );
  };

  const formatForSlack = (creds: UserCredentials) =>
    `New User Account Created
Email: ${creds.email}
Password: ${creds.password}

Please change your password after first login.`;

  if (data.length === 0) {
    return (
      <div className="py-12 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" />
        <h3 className="mt-4 text-lg font-semibold">
          All employees provisioned!
        </h3>
        <p className="text-muted-foreground mt-2">
          Every active employee has a user account.
        </p>
      </div>
    );
  }

  const columns: ColumnDef<PersonWithoutUserDTO>[] = [
    {
      id: "employee",
      accessorFn: (row) => `${row.firstName} ${row.lastName}`,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Employee" />
      ),
      cell: ({ row }) => {
        const person = row.original;
        return (
          <div className="flex items-start gap-2">
            <User className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-medium">
                {person.firstName} {person.lastName}
              </div>
              {person.title && (
                <div className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
                  <Briefcase className="h-3 w-3" />
                  {person.title}
                </div>
              )}
              {person.employeeId && (
                <div className="text-muted-foreground mt-0.5 font-mono text-xs">
                  ID: {person.employeeId}
                </div>
              )}
            </div>
          </div>
        );
      },
      meta: { label: "Employee" },
    },
    {
      accessorKey: "email",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Email" />
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Mail className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
          <CopyableCodeCell value={row.original.email} label="email" />
        </div>
      ),
      meta: { label: "Email" },
    },
    {
      id: "organization",
      accessorFn: (row) => row.orgUnit.name,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Organization" />
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Building2 className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
          <span className="text-sm">{row.original.orgUnit.name}</span>
        </div>
      ),
      meta: { label: "Organization" },
    },
    {
      id: "role",
      header: "Role",
      cell: () => <Badge variant="secondary">Not mapped</Badge>,
      meta: { label: "Role" },
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPersonToLink(row.original)}
          >
            <Link2 className="mr-1.5 h-3.5 w-3.5" />
            Link to Existing User
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={() => setSelectedPerson(row.original)}
          >
            Create User Account
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="space-y-3">
        <div className="text-muted-foreground text-sm">
          Found {data.length} employee{data.length === 1 ? "" : "s"} without
          user accounts
        </div>

        <DataTable
          columns={columns}
          data={filteredData}
          showColumnToggle={false}
          hasActiveFilters={filters.hasActiveFilters}
          onResetFilters={filters.clearFilters}
          emptyMessage="No matching employees."
          toolbarSlot={
            <TableToolbar
              hasActiveFilters={filters.hasActiveFilters}
              onResetFilters={filters.clearFilters}
            >
              <TableSearch
                value={filters.searchTerm}
                onChange={filters.setSearchTerm}
                placeholder="Search by name, email, title or organization..."
              />
              {orgOptions.length > 1 && (
                <TableFilterSelect
                  value={filters.filters.org}
                  onChange={(v) => filters.setFilter("org", v)}
                  options={orgOptions}
                  placeholder="Organization"
                  allLabel="All organizations"
                />
              )}
            </TableToolbar>
          }
        />
      </div>

      <AlertDialog
        open={!!selectedPerson}
        onOpenChange={(open) => !open && setSelectedPerson(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create User Account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will create a login account for{" "}
              <strong>
                {selectedPerson?.firstName} {selectedPerson?.lastName}
              </strong>{" "}
              ({selectedPerson?.email}) with a secure random password.
              <br />
              <br />
              The password will be displayed only once. Make sure to copy and
              securely share it with the employee.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCreating}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              onClick={confirmCreateUser}
              disabled={isCreating}
            >
              {isCreating ? "Creating..." : "Create Account"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!credentials} onOpenChange={handleCredentialsOpenChange}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>User Account Created</DialogTitle>
            <DialogDescription>
              Account created for <strong>{credentials?.personName}</strong>.
              Copy these credentials and share them securely with the employee.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="email-display">Email</Label>
              <div className="flex gap-2">
                <Input
                  id="email-display"
                  value={credentials?.email || ""}
                  readOnly
                  className="font-mono text-sm"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    credentials && copyToClipboard(credentials.email, "email")
                  }
                >
                  {copiedField === "email" ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password-display">Password</Label>
              <div className="flex gap-2">
                <Input
                  id="password-display"
                  value={credentials?.password || ""}
                  readOnly
                  className="border-yellow-200 bg-yellow-50 font-mono text-sm dark:border-yellow-800 dark:bg-yellow-950/20"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    credentials &&
                    copyToClipboard(credentials.password, "password")
                  }
                >
                  {copiedField === "password" ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">
                This password will only be shown once. Copy it now!
              </p>
            </div>

            <div className="space-y-2">
              <Label>Quick Actions</Label>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    if (credentials) {
                      copyToClipboard(formatForSlack(credentials), "both");
                    }
                  }}
                >
                  {copiedField === "both" ? (
                    <>
                      <Check className="mr-2 h-4 w-4" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="mr-2 h-4 w-4" />
                      Copy for Slack/Teams
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => handleCredentialsOpenChange(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LinkPersonToUserDialog
        person={personToLink}
        onClose={handleLinkDialogClose}
      />
    </>
  );
}
