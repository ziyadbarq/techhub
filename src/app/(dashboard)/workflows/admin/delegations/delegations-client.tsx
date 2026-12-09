"use client";
"use no memo";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import {
  Badge,
  Button,
  Card,
  confirm,
  FieldLabel,
  Select,
} from "@/components/design";
import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
} from "@/components/ui/data-table";
import { DateField } from "@/components/workflows/date-field";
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

export function DelegationsClient({
  initial,
  users,
}: {
  initial: Delegation[];
  users: User[];
}) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [from, setFrom] = useState(users[0]?.id ?? "");
  const [to, setTo] = useState(users[1]?.id ?? users[0]?.id ?? "");
  const [startsAt, setStartsAt] = useState(
    new Date().toISOString().slice(0, 16),
  );
  const [endsAt, setEndsAt] = useState("");
  const [hasEndDate, setHasEndDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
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
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Failed");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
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
    await fetch(`/api/workflow/admin/delegations/${id}`, { method: "DELETE" });
    setList(list.map((d) => (d.id === id ? { ...d, isActive: false } : d)));
  }

  return (
    <div className="space-y-4">
      <Card>
        <h3 className="text-h5">Add delegation</h3>
        <p className="text-caption text-stone mt-1">
          Reroute every assignment from one user to another while they&apos;re
          out.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <FieldLabel required>From</FieldLabel>
            <Select value={from} onChange={(e) => setFrom(e.target.value)}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name || u.email}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <FieldLabel required>To</FieldLabel>
            <Select value={to} onChange={(e) => setTo(e.target.value)}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name || u.email}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <FieldLabel required>Starts</FieldLabel>
            <DateField value={startsAt} onChange={setStartsAt} withTime />
          </div>
          <div className="space-y-2">
            <label className="text-body-sm-medium text-charcoal flex cursor-pointer items-center gap-2">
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
              <DateField value={endsAt} onChange={setEndsAt} withTime />
            ) : (
              <p className="text-caption text-stone">
                Open-ended — delegation stays active until you deactivate it
                manually.
              </p>
            )}
          </div>
        </div>

        {error ? (
          <p className="text-body-sm mt-3 text-[var(--color-coral-dark)]">
            {error}
          </p>
        ) : null}

        <div className="mt-4">
          <Button
            onClick={add}
            disabled={!from || !to || busy}
            variant="primary"
          >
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
                  <Badge tone="success">Active</Badge>
                ) : (
                  <Badge tone="neutral">Inactive</Badge>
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
                      className="text-body-sm-medium text-[var(--color-coral-dark)] hover:underline"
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
