"use client";
"use no memo";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable, DataTableColumnHeader } from "@/components/ui/data-table";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirm } from "@/components/ui/confirm-dialog";
import { NativeSelect } from "@/components/ui/native-select";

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
      <Card className="p-5">
        <h3 className="text-base font-semibold">Add subscription</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <NativeSelect
            value={formId}
            onChange={(e) => setFormId(e.target.value)}
          >
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </NativeSelect>
          <Button onClick={add} disabled={!formId || !roleId || busy}>
            {busy ? "Adding…" : "Subscribe role"}
          </Button>
        </div>
        {error ? (
          <p className="text-destructive mt-3 text-sm">{error}</p>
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
                    className="text-destructive text-sm font-medium hover:underline"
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
