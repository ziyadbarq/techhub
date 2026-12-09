/**
 * Users Without Persons Table
 *
 * Displays Users without linked Person records using DataTable.
 */

"use client";
"use no memo";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Mail, Link2, CheckCircle2, User as UserIcon } from "lucide-react";

import type { UserWithoutPersonDTO } from "@/interface-adapters/controllers/user-provisioning.controller";
import { Button } from "@/components/ui/button";
import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
} from "@/components/ui/data-table";
import { UserAvatar } from "@/components/shared/user-avatar";
import { LinkUserToPersonDialog } from "./LinkUserToPersonDialog";

interface UsersWithoutPersonsTableProps {
  data: UserWithoutPersonDTO[];
}

export function UsersWithoutPersonsTable({
  data,
}: UsersWithoutPersonsTableProps) {
  const router = useRouter();
  const [selectedUser, setSelectedUser] =
    React.useState<UserWithoutPersonDTO | null>(null);

  const handleDialogClose = (linked: boolean) => {
    setSelectedUser(null);
    if (linked) {
      router.refresh();
    }
  };

  if (data.length === 0) {
    return (
      <div className="py-12 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" />
        <h3 className="mt-4 text-lg font-semibold">All users linked!</h3>
        <p className="text-muted-foreground mt-2">
          Every user has a Person record linked.
        </p>
      </div>
    );
  }

  const columns: ColumnDef<UserWithoutPersonDTO>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="User" />
      ),
      cell: ({ row }) => {
        const user = row.original;
        return (
          <div className="flex items-center gap-3">
            <UserAvatar
              name={user.name || undefined}
              email={user.email}
              image={user.image || undefined}
              size="sm"
            />
            <div>
              <div className="font-medium">
                {user.name || (
                  <span className="text-muted-foreground italic">No name</span>
                )}
              </div>
              <div className="text-muted-foreground flex items-center gap-1 text-xs">
                <UserIcon className="h-3 w-3" />
                User Account
              </div>
            </div>
          </div>
        );
      },
      meta: { label: "User" },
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
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Created" />
      ),
      cell: ({ row }) => <DateCell value={row.original.createdAt} />,
      meta: { label: "Created" },
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="default"
            onClick={() => setSelectedUser(row.original)}
          >
            <Link2 className="mr-1.5 h-3.5 w-3.5" />
            Link to Person
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="space-y-3">
        <div className="text-muted-foreground text-sm">
          Found {data.length} user{data.length === 1 ? "" : "s"} without linked
          Person records
        </div>

        <DataTable
          columns={columns}
          data={data}
          searchable
          searchPlaceholder="Search by name or email..."
          showColumnToggle={false}
          emptyMessage="No matching users."
        />
      </div>

      <LinkUserToPersonDialog user={selectedUser} onClose={handleDialogClose} />
    </>
  );
}
