/**
 * @vitest-environment jsdom
 */

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ColumnDef } from "@tanstack/react-table";

import {
  DataTable,
  DataTableColumnHeader,
  CopyableCodeCell,
} from "@/components/ui/data-table";
import { buildFacetOptions } from "@/components/ui/table-filter-select";

interface RowItem {
  id: string;
  name: string;
  code: string;
  category: string;
}

const sampleData: RowItem[] = [
  { id: "1", name: "Alpha", code: "alpha:read", category: "core" },
  { id: "2", name: "Beta", code: "beta:write", category: "admin" },
];

describe("DataTable", () => {
  it("guards onRowClick against interactive descendants", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onAction = vi.fn();

    const columns: ColumnDef<RowItem>[] = [
      {
        accessorKey: "name",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Name" />
        ),
      },
      {
        accessorKey: "code",
        header: "Code",
        cell: ({ row }) => <CopyableCodeCell value={row.original.code} />,
      },
      {
        id: "btn",
        header: "Action",
        cell: ({ row }) => (
          <button type="button" onClick={() => onAction(row.original.id)}>
            Trigger
          </button>
        ),
      },
    ];

    render(
      <DataTable
        columns={columns}
        data={sampleData}
        onRowClick={onRowClick}
        showColumnToggle={false}
      />,
    );

    // Clicking a button inside the row must NOT fire onRowClick
    await user.click(screen.getAllByRole("button", { name: "Trigger" })[0]);
    expect(onAction).toHaveBeenCalledWith("1");
    expect(onRowClick).not.toHaveBeenCalled();

    // Clicking plain cell text fires onRowClick
    await user.click(screen.getByText("Alpha"));
    expect(onRowClick).toHaveBeenCalledWith(sampleData[0]);
  });

  it("uses visible leaf column count for empty-state colSpan when columns are hidden", () => {
    const columns: ColumnDef<RowItem>[] = [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "code", header: "Code" },
      { accessorKey: "category", header: "Category" },
    ];

    const { container } = render(
      <DataTable
        columns={columns}
        data={[]}
        initialColumnVisibility={{ category: false }}
        emptyMessage="Nothing here"
      />,
    );

    const emptyCell = container.querySelector("tbody td");
    expect(emptyCell).toHaveAttribute("colspan", "2");
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });

  it("renders Clear filters button in empty state when filtered", async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const columns: ColumnDef<RowItem>[] = [
      { accessorKey: "name", header: "Name" },
    ];

    render(
      <DataTable
        columns={columns}
        data={[]}
        hasActiveFilters
        onResetFilters={onReset}
        emptyMessage="No matches"
      />,
    );

    await user.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("displays the active pageSize in the Rows per page selector for 20 and custom sizes", () => {
    const columns: ColumnDef<RowItem>[] = [
      { accessorKey: "name", header: "Name" },
    ];
    const manyRows: RowItem[] = Array.from({ length: 30 }, (_, i) => ({
      id: `${i + 1}`,
      name: `Row ${i + 1}`,
      code: `row:${i + 1}`,
      category: "core",
    }));

    const { unmount } = render(
      <DataTable
        columns={columns}
        data={manyRows}
        pagination={{ pageSize: 20 }}
      />,
    );

    expect(
      screen.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveTextContent("20");

    unmount();

    render(
      <DataTable
        columns={columns}
        data={manyRows}
        pagination={{ pageSize: 25 }}
      />,
    );

    expect(
      screen.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveTextContent("25");
  });
});

describe("buildFacetOptions", () => {
  it("deduplicates, sorts, and formats option labels", () => {
    const options = buildFacetOptions(
      [
        { resource: "asset-models" },
        { resource: "users" },
        { resource: "asset-models" },
        { resource: "" },
      ],
      (r) => r.resource,
      (v) => v.replace(/-/g, " "),
    );

    expect(options).toEqual([
      { value: "asset-models", label: "asset models" },
      { value: "users", label: "users" },
    ]);
  });
});
