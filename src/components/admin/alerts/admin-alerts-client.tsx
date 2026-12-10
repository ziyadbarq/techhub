"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateFull } from "@/lib/utils/date-format";
import {
  acknowledgeAdminAlertAction,
  listAdminAlertsAction,
} from "@/interface-adapters/controllers/admin-alerts.controller";
import type {
  AdminAlertDTO,
  PaginatedAdminAlertsDTO,
} from "@/interface-adapters/presenters/admin-alert.presenter";

type StatusFilter = "ALL" | "OPEN" | "ACKNOWLEDGED";
type LevelFilter = "ALL" | "WARN" | "ERROR";

interface AdminAlertsClientProps {
  initialData: PaginatedAdminAlertsDTO;
}

export function AdminAlertsClient({ initialData }: AdminAlertsClientProps) {
  const [data, setData] = React.useState(initialData);
  const [status, setStatus] = React.useState<StatusFilter>("OPEN");
  const [level, setLevel] = React.useState<LevelFilter>("ALL");
  const [search, setSearch] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  const load = React.useCallback(
    async (next: {
      page: number;
      status: StatusFilter;
      level: LevelFilter;
      search: string;
    }) => {
      setIsLoading(true);
      const result = await listAdminAlertsAction({
        page: next.page,
        pageSize: data.pageSize,
        status: next.status === "ALL" ? undefined : next.status,
        level: next.level === "ALL" ? undefined : next.level,
        search: next.search || undefined,
      });
      setIsLoading(false);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setData(result.data);
      setExpandedId(null);
    },
    [data.pageSize],
  );

  const applyFilters = (overrides: Partial<Parameters<typeof load>[0]>) => {
    void load({
      page: 1,
      status,
      level,
      search: appliedSearch,
      ...overrides,
    });
  };

  const acknowledge = async (alert: AdminAlertDTO) => {
    const result = await acknowledgeAdminAlertAction(alert.id);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Alert acknowledged");
    void load({
      page: data.page,
      status,
      level,
      search: appliedSearch,
    });
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(["OPEN", "ACKNOWLEDGED", "ALL"] as const).map((value) => (
            <Button
              key={value}
              variant={status === value ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setStatus(value);
                applyFilters({ status: value });
              }}
            >
              {value === "ALL"
                ? "All"
                : value === "OPEN"
                  ? "Open"
                  : "Acknowledged"}
            </Button>
          ))}
          <span className="mx-2 h-6 border-l" />
          {(["ALL", "ERROR", "WARN"] as const).map((value) => (
            <Button
              key={value}
              variant={level === value ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setLevel(value);
                applyFilters({ level: value });
              }}
            >
              {value === "ALL"
                ? "All levels"
                : value === "ERROR"
                  ? "Errors"
                  : "Warnings"}
            </Button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedSearch(search.trim());
            applyFilters({ search: search.trim() });
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search message or source"
            className="max-w-md"
          />
          <Button type="submit" variant="outline" disabled={isLoading}>
            Search
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Last seen</TableHead>
              <TableHead>Level</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Message</TableHead>
              <TableHead className="text-right">Count</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-muted-foreground text-center"
                >
                  No alerts match these filters.
                </TableCell>
              </TableRow>
            )}
            {data.data.map((alert) => (
              <React.Fragment key={alert.id}>
                <TableRow
                  className="cursor-pointer"
                  onClick={() =>
                    setExpandedId(expandedId === alert.id ? null : alert.id)
                  }
                >
                  <TableCell className="whitespace-nowrap">
                    {formatDateFull(alert.lastSeenAt)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        alert.level === "ERROR" ? "destructive" : "outline"
                      }
                    >
                      {alert.level === "ERROR" ? "Error" : "Warning"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {alert.source}
                  </TableCell>
                  <TableCell className="max-w-md truncate">
                    {alert.message}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {alert.occurrenceCount}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        alert.status === "OPEN" ? "secondary" : "outline"
                      }
                    >
                      {alert.status === "OPEN" ? "Open" : "Acknowledged"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {alert.status === "OPEN" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(event) => {
                          event.stopPropagation();
                          void acknowledge(alert);
                        }}
                      >
                        Acknowledge
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
                {expandedId === alert.id && (
                  <TableRow>
                    <TableCell colSpan={7} className="bg-muted/30">
                      <AlertDetails alert={alert} />
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            ))}
          </TableBody>
        </Table>
      </Card>

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {data.total} alert{data.total === 1 ? "" : "s"} · page {data.page} of{" "}
          {Math.max(data.totalPages, 1)}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || data.page <= 1}
            onClick={() =>
              void load({
                page: data.page - 1,
                status,
                level,
                search: appliedSearch,
              })
            }
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || data.page >= data.totalPages}
            onClick={() =>
              void load({
                page: data.page + 1,
                status,
                level,
                search: appliedSearch,
              })
            }
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Shows the latest occurrence's details. Lists of per-item errors (for
 * example the user sync's `errors`) render as a table so each issue is clear.
 */
function AlertDetails({ alert }: { alert: AdminAlertDTO }) {
  const { errors, ...rest } = alert.context as {
    errors?: unknown;
    [key: string]: unknown;
  };
  const issues = Array.isArray(errors)
    ? errors.filter(
        (item): item is Record<string, unknown> =>
          typeof item === "object" && item !== null,
      )
    : [];
  const columns = Array.from(
    new Set(issues.flatMap((issue) => Object.keys(issue))),
  );

  return (
    <div className="space-y-4 py-2 text-sm">
      <div className="text-muted-foreground">
        First seen {formatDateFull(alert.firstSeenAt)} · last seen{" "}
        {formatDateFull(alert.lastSeenAt)} · {alert.occurrenceCount} occurrence
        {alert.occurrenceCount === 1 ? "" : "s"}
        {alert.acknowledgedAt &&
          ` · acknowledged ${formatDateFull(alert.acknowledgedAt)}`}
      </div>

      {issues.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-medium">Exact issues ({issues.length})</h3>
          <div className="overflow-x-auto rounded border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted">
                <tr>
                  {columns.map((column) => (
                    <th key={column} className="px-3 py-2 font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {issues.map((issue, index) => (
                  <tr key={index} className="border-t">
                    {columns.map((column) => (
                      <td key={column} className="px-3 py-2 align-top">
                        {formatValue(issue[column])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="font-medium">Context</h3>
        <pre className="bg-background max-h-80 overflow-auto rounded border p-3 text-xs">
          {JSON.stringify(rest, null, 2)}
        </pre>
      </div>
    </div>
  );
}

function formatValue(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}
