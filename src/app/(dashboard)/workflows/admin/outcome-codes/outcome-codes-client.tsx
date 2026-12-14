"use client";
"use no memo";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
} from "@/components/ui/data-table";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirm } from "@/components/ui/confirm-dialog";
import { FieldLabel } from "@/components/ui/field-label";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

const GENERIC_OUTCOMES = [
  "SUCCESSFUL",
  "SUCCESSFUL_WITH_ISSUES",
  "UNSUCCESSFUL",
  "WITHDRAWN",
  "REJECTED",
  "SUPERSEDED",
  "ABANDONED",
  "EXPIRED",
] as const;

interface FormRef {
  id: string;
  name: string;
}
interface Code {
  id: string;
  key: string;
  label: string;
  description: string | null;
  genericOutcome: string;
  isActive: boolean;
  form: FormRef | null;
}

export function OutcomeCodesClient({
  initial,
  forms,
}: {
  initial: Code[];
  forms: FormRef[];
}) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [genericOutcome, setGenericOutcome] =
    useState<(typeof GENERIC_OUTCOMES)[number]>("UNSUCCESSFUL");
  const [formId, setFormId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/workflow/admin/outcome-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          label,
          description: description || undefined,
          genericOutcome,
          formId: formId || undefined,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Failed");
      }
      const body = (await response.json()) as { code: Code };
      setList([...list, body.code]);
      setKey("");
      setLabel("");
      setDescription("");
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
        title: "Deactivate outcome code?",
        message:
          "It won't appear as a choice on new closures, but historical entries keep their reference.",
        confirmLabel: "Deactivate",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/workflow/admin/outcome-codes/${id}`, {
      method: "DELETE",
    });
    setList(list.map((c) => (c.id === id ? { ...c, isActive: false } : c)));
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="text-base font-semibold">Add outcome code</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <FieldLabel>Key</FieldLabel>
            <Input
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              placeholder="ROLLED_BACK"
              className="font-mono"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel required>Label</FieldLabel>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Rolled back"
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <FieldLabel>Description</FieldLabel>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div className="space-y-2">
            <FieldLabel
              required
              helper="The canonical generic outcome this maps to (used for cross-module reporting)."
            >
              Generic outcome
            </FieldLabel>
            <NativeSelect
              value={genericOutcome}
              onChange={(e) =>
                setGenericOutcome(e.target.value as typeof genericOutcome)
              }
            >
              {GENERIC_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <FieldLabel helper="Leave blank to make this code available for all forms in the org.">
              Form scope (optional)
            </FieldLabel>
            <NativeSelect
              value={formId}
              onChange={(e) => setFormId(e.target.value)}
            >
              <option value="">All forms</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        {error ? (
          <p className="text-destructive mt-3 text-sm">{error}</p>
        ) : null}
        <div className="mt-4">
          <Button onClick={add} disabled={!key || !label || busy}>
            {busy ? "Adding…" : "Add code"}
          </Button>
        </div>
      </Card>

      <DataTable
        columns={
          [
            {
              accessorKey: "key",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Key" />
              ),
              cell: ({ row }) => (
                <CopyableCodeCell
                  value={row.original.key}
                  label="outcome key"
                />
              ),
            },
            {
              accessorKey: "label",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Label" />
              ),
              cell: ({ row }) => (
                <span className="font-medium">{row.original.label}</span>
              ),
            },
            {
              accessorKey: "genericOutcome",
              header: ({ column }) => (
                <DataTableColumnHeader
                  column={column}
                  title="Generic outcome"
                />
              ),
              cell: ({ row }) => (
                <span className="text-muted-foreground font-mono text-xs">
                  {row.original.genericOutcome}
                </span>
              ),
            },
            {
              id: "form",
              accessorFn: (c) => c.form?.name ?? "All forms",
              header: ({ column }) => (
                <DataTableColumnHeader column={column} title="Form scope" />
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
          ] satisfies ColumnDef<Code>[]
        }
        data={list}
        searchable
        searchPlaceholder="Search outcome codes..."
        showColumnToggle={false}
        hidePaginationIfSinglePage
        emptyMessage="No outcome codes yet."
      />
    </div>
  );
}
