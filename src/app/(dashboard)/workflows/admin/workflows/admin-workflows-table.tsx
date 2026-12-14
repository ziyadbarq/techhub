"use client";
"use no memo";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";

import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableColumnHeader,
  NumericCell,
} from "@/components/ui/data-table";

export interface AdminWorkflowRow {
  id: string;
  name: string;
  isBuiltIn: boolean;
  publishedVersion: number | null;
  versionCount: number;
  formCount: number;
}

const columns: ColumnDef<AdminWorkflowRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Name" />
    ),
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-2 font-medium">
        {row.original.name}
        {row.original.isBuiltIn ? (
          <Badge variant="outline">Built-in</Badge>
        ) : null}
      </span>
    ),
    meta: { label: "Name" },
  },
  {
    accessorKey: "publishedVersion",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Published" />
    ),
    cell: ({ row }) =>
      row.original.publishedVersion !== null ? (
        <Badge variant="success">v{row.original.publishedVersion}</Badge>
      ) : (
        <Badge variant="outline">Draft only</Badge>
      ),
    meta: { label: "Published" },
  },
  {
    accessorKey: "versionCount",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Versions" align="right" />
    ),
    cell: ({ row }) => <NumericCell value={row.original.versionCount} />,
    meta: { label: "Versions" },
  },
  {
    accessorKey: "formCount",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Forms" align="right" />
    ),
    cell: ({ row }) => <NumericCell value={row.original.formCount} />,
    meta: { label: "Forms" },
  },
  {
    id: "actions",
    enableSorting: false,
    enableHiding: false,
    cell: ({ row }) => (
      <div className="text-right">
        <Link
          href={`/workflows/designer/${row.original.id}`}
          className="text-primary text-sm font-medium hover:underline"
        >
          {row.original.isBuiltIn ? "View →" : "Edit →"}
        </Link>
      </div>
    ),
  },
];

export function AdminWorkflowsTable({
  definitions,
}: {
  definitions: AdminWorkflowRow[];
}) {
  const router = useRouter();

  return (
    <DataTable
      columns={columns}
      data={definitions}
      searchable
      searchPlaceholder="Search workflows..."
      showColumnToggle
      emptyMessage="No workflows yet."
      onRowClick={(d) => router.push(`/workflows/designer/${d.id}`)}
    />
  );
}
