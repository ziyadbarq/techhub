"use client";
"use no memo";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable, DataTableColumnHeader } from "@/components/ui/data-table";

import { Button, Card, confirm, Select } from "@/components/design";

interface NamedRef {
  id: string;
  name: string;
}
interface Subscription {
  id: string;
  form: NamedRef;
  role: NamedRef;
}

export function WatcherSubscriptionsClient({
  initial,
  forms,
  roles,
}: {
  initial: Subscription[];
  forms: NamedRef[];
  roles: NamedRef[];
}) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [formId, setFormId] = useState(forms[0]?.id ?? "");
  const [roleId, setRoleId] = useState(roles[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        "/api/workflow/admin/watcher-subscriptions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ formId, roleId }),
        },
      );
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

  async function remove(id: string) {
    if (
      !(await confirm({
        title: "Remove watcher subscription?",
        message:
          "Future requests on this form won't auto-add the role as watchers.",
        confirmLabel: "Remove",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/workflow/admin/watcher-subscriptions/${id}`, {
      method: "DELETE",
    });
    setList(list.filter((s) => s.id !== id));
  }

  return (
    <div className="space-y-4">
      <Card>
        <h3 className="text-h5">Add subscription</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Select value={formId} onChange={(e) => setFormId(e.target.value)}>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          <Select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
          <Button
            onClick={add}
            disabled={!formId || !roleId || busy}
            variant="primary"
          >
            {busy ? "Adding…" : "Subscribe role"}
          </Button>
        </div>
        {error ? (
          <p className="text-body-sm mt-3 text-[var(--color-coral-dark)]">
            {error}
          </p>
        ) : null}
      </Card>

      <DataTable
        columns={
          [
            {
              id: "form",
              accessorFn: (s) => s.form.name,
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Form" />
              ),
              cell: ({ row }) => (
                <span className="font-medium">{row.original.form.name}</span>
              ),
            },
            {
              id: "role",
              accessorFn: (s) => s.role.name,
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Role" />
              ),
            },
            {
              id: "actions",
              enableSorting: false,
              enableHiding: false,
              cell: ({ row }) => (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => remove(row.original.id)}
                    className="text-body-sm-medium text-[var(--color-coral-dark)] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ),
            },
          ] satisfies ColumnDef<Subscription>[]
        }
        data={list}
        searchable
        searchPlaceholder="Search subscriptions..."
        showColumnToggle={false}
        hidePaginationIfSinglePage
        emptyMessage="No subscriptions yet."
      />
    </div>
  );
}
