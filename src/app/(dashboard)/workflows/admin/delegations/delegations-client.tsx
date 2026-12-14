"use client";
"use no memo";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirm } from "@/components/ui/confirm-dialog";
import { FieldLabel } from "@/components/ui/field-label";
import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
} from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import { UserCombobox } from "@/components/workflows/user-combobox";
import { UserQuickCard } from "@/components/workflows/user-quick-card";

interface User {
  id: string;
  name: string | null;
  email: string;
}
interface Delegation {
  id: string;
  isActive: boolean;
  startsAt: string;
  endsAt: string | null;
  fromUser: User;
  toUser: User;
}

function localDateTimeNow(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function DelegationsClient({
  initial,
  users,
}: {
  initial: Delegation[];
  users: User[];
}) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [hasEndDate, setHasEndDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setList(initial);
  }, [initial]);

  useEffect(() => {
    setStartsAt((prev) => prev || localDateTimeNow());
  }, []);

  async function add() {
    if (!from || !to || !startsAt) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/workflow/admin/delegations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromUserId: from,
          toUserId: to,
          startsAt: new Date(startsAt).toISOString(),
          endsAt:
            hasEndDate && endsAt ? new Date(endsAt).toISOString() : undefined,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        delegation?: Delegation;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          body.message || body.error || "Failed to add delegation",
        );
      }
      if (body.delegation) {
        setList((prev) => [body.delegation!, ...prev]);
      }
      setFrom(null);
      setTo(null);
      setHasEndDate(false);
      setEndsAt("");
      toast.success("Delegation added");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(id: string) {
    if (
      !(await confirm({
        title: "Deactivate delegation?",
        message: "New assignments will route to the original user again.",
        confirmLabel: "Deactivate",
        danger: true,
      }))
    )
      return;

    try {
      const response = await fetch(`/api/workflow/admin/delegations/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
        };
        throw new Error(
          body.message || body.error || "Failed to deactivate delegation",
        );
      }
      setList((prev) =>
        prev.map((d) => (d.id === id ? { ...d, isActive: false } : d)),
      );
      toast.success("Delegation deactivated");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="text-base font-semibold">Add delegation</h3>
        <p className="text-muted-foreground mt-1 text-xs">
          Reroute every assignment from one user to another while they&apos;re
          out.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <FieldLabel required>From</FieldLabel>
            <UserCombobox
              users={users}
              value={from}
              onChange={setFrom}
              placeholder="Select person going out of office"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel required>To</FieldLabel>
            <UserCombobox
              users={users}
              value={to}
              onChange={setTo}
              placeholder="Select delegate"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel required>Starts</FieldLabel>
            <DatePicker value={startsAt} onChange={setStartsAt} withTime />
          </div>
          <div className="space-y-2">
            <label className="text-foreground flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={hasEndDate}
                onChange={(e) => {
                  setHasEndDate(e.target.checked);
                  if (!e.target.checked) setEndsAt("");
                }}
              />
              Set an end date
            </label>
            {hasEndDate ? (
              <DatePicker value={endsAt} onChange={setEndsAt} withTime />
            ) : (
              <p className="text-muted-foreground text-xs">
                Open-ended — delegation stays active until you deactivate it
                manually.
              </p>
            )}
          </div>
        </div>

        {error ? (
          <p className="text-destructive mt-3 text-sm">{error}</p>
        ) : null}

        <div className="mt-4">
          <Button onClick={add} disabled={!from || !to || !startsAt || busy}>
            {busy ? "Adding…" : "Add delegation"}
          </Button>
        </div>
      </Card>

      <DataTable
        columns={
          [
            {
              id: "from",
              accessorFn: (d) => d.fromUser.name || d.fromUser.email,
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="From" />
              ),
              cell: ({ row }) => (
                <UserQuickCard
                  userId={row.original.fromUser.id}
                  name={
                    row.original.fromUser.name || row.original.fromUser.email
                  }
                />
              ),
            },
            {
              id: "to",
              accessorFn: (d) => d.toUser.name || d.toUser.email,
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="To" />
              ),
              cell: ({ row }) => (
                <UserQuickCard
                  userId={row.original.toUser.id}
                  name={row.original.toUser.name || row.original.toUser.email}
                />
              ),
            },
            {
              accessorKey: "startsAt",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Starts" />
              ),
              cell: ({ row }) => (
                <DateCell value={row.original.startsAt} includeTime />
              ),
            },
            {
              accessorKey: "endsAt",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Ends" />
              ),
              cell: ({ row }) => (
                <DateCell value={row.original.endsAt} includeTime />
              ),
            },
            {
              accessorKey: "isActive",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Status" />
              ),
              cell: ({ row }) =>
                row.original.isActive ? (
                  <Badge variant="success">Active</Badge>
                ) : (
                  <Badge variant="outline">Inactive</Badge>
                ),
            },
            {
              id: "actions",
              enableSorting: false,
              enableHiding: false,
              cell: ({ row }) => (
                <div className="text-right">
                  {row.original.isActive ? (
                    <button
                      type="button"
                      onClick={() => deactivate(row.original.id)}
                      className="text-destructive text-sm font-medium hover:underline"
                    >
                      Deactivate
                    </button>
                  ) : null}
                </div>
              ),
            },
          ] satisfies ColumnDef<Delegation>[]
        }
        data={list}
        searchable
        searchPlaceholder="Search by person, date or status..."
        showColumnToggle={false}
        emptyMessage="No delegations yet."
      />
    </div>
  );
}
