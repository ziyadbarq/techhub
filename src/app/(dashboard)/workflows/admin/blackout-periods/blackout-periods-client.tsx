"use client";
"use no memo";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
} from "@/components/ui/data-table";

import {
  Badge,
  Button,
  Card,
  confirm,
  FieldLabel,
  Select,
  TextInput,
} from "@/components/design";
import { DateField } from "@/components/workflows/date-field";

interface Period {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  behavior: string;
  reason: string | null;
}

export function BlackoutPeriodsClient({ initial }: { initial: Period[] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [behavior, setBehavior] = useState<"BLOCK" | "WARN" | "IGNORE">(
    "BLOCK",
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/workflow/admin/blackout-periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          behavior,
          reason: reason || undefined,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Failed");
      }
      const body = (await response.json()) as { period: Period };
      setList([...list, body.period]);
      setName("");
      setReason("");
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
        title: "Delete blackout period?",
        confirmLabel: "Delete",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/workflow/admin/blackout-periods/${id}`, {
      method: "DELETE",
    });
    setList(list.filter((p) => p.id !== id));
  }

  return (
    <div className="space-y-4">
      <Card>
        <h3 className="text-h5">Add period</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <div className="space-y-2">
            <FieldLabel required>Name</FieldLabel>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <FieldLabel required>Starts</FieldLabel>
            <DateField value={startsAt} onChange={setStartsAt} withTime />
          </div>
          <div className="space-y-2">
            <FieldLabel required>Ends</FieldLabel>
            <DateField value={endsAt} onChange={setEndsAt} withTime />
          </div>
          <div className="space-y-2">
            <FieldLabel>Behavior</FieldLabel>
            <Select
              value={behavior}
              onChange={(e) => setBehavior(e.target.value as typeof behavior)}
            >
              <option value="BLOCK">BLOCK</option>
              <option value="WARN">WARN</option>
              <option value="IGNORE">IGNORE</option>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <FieldLabel>Reason</FieldLabel>
            <TextInput
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        {error ? (
          <p className="text-body-sm mt-3 text-[var(--color-coral-dark)]">
            {error}
          </p>
        ) : null}
        <div className="mt-3">
          <Button
            onClick={add}
            disabled={!name || !startsAt || !endsAt || busy}
            variant="primary"
          >
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
      </Card>

      <DataTable
        columns={
          [
            {
              accessorKey: "name",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Name" />
              ),
              cell: ({ row }) => (
                <span className="font-medium">{row.original.name}</span>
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
              accessorKey: "behavior",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Behavior" />
              ),
              cell: ({ row }) => (
                <Badge
                  tone={
                    row.original.behavior === "BLOCK"
                      ? "danger"
                      : row.original.behavior === "WARN"
                        ? "yellow"
                        : "neutral"
                  }
                >
                  {row.original.behavior}
                </Badge>
              ),
            },
            {
              accessorKey: "reason",
              header: "Reason",
              cell: ({ row }) => (
                <span className="text-muted-foreground text-sm">
                  {row.original.reason ?? "—"}
                </span>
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
                    Delete
                  </button>
                </div>
              ),
            },
          ] satisfies ColumnDef<Period>[]
        }
        data={list}
        searchable
        searchPlaceholder="Search blackout periods..."
        showColumnToggle={false}
        hidePaginationIfSinglePage
        emptyMessage="No periods yet."
      />
    </div>
  );
}
