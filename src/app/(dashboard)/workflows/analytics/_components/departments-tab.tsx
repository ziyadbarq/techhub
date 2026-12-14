"use client";

import { Building2, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Card } from "@/components/ui/card";
import { UserQuickList } from "@/components/workflows/user-quick-card";
import {
  classifyEntrySeverity,
  formatBusinessDaysCompact,
  formatRiyadhDateTime,
  formatSmartBusinessDays,
  type DepartmentMetric,
} from "@/lib/workflows/analytics";
import {
  ContactActions,
  ExportMenu,
  SeverityBadge,
  severityBorderClass,
} from "./shared";
import { RequestPreviewDrawer } from "./request-preview-drawer";

const DEPT_STEP_PREVIEW_LIMIT = 5;

export function DepartmentsTab({
  departments,
  range,
  formId,
  initialOrgUnitId,
}: {
  departments: DepartmentMetric[];
  range: string;
  formId: string | null;
  initialOrgUnitId: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string>(
    initialOrgUnitId ?? departments[0]?.orgUnitId ?? "",
  );
  const [previewRequestId, setPreviewRequestId] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>(
    {},
  );

  const selectedDept =
    departments.find((d) => d.orgUnitId === selectedId) ??
    departments[0] ??
    null;

  const stepGroups = useMemo(() => {
    if (!selectedDept) return [];
    const map = new Map<
      string,
      {
        stepName: string;
        items: DepartmentMetric["entries"];
        totalDays: number;
      }
    >();
    for (const item of selectedDept.entries) {
      const existing = map.get(item.stepName) ?? {
        stepName: item.stepName,
        items: [],
        totalDays: 0,
      };
      existing.items.push(item);
      existing.totalDays += item.businessDays;
      map.set(item.stepName, existing);
    }
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        avgDays: g.items.length > 0 ? g.totalDays / g.items.length : 0,
      }))
      .sort((a, b) => b.avgDays - a.avgDays);
  }, [selectedDept]);

  if (departments.length === 0) {
    return (
      <Card className="p-5 py-12 text-center">
        <p className="text-foreground text-sm">No pending department backlog</p>
        <p className="text-muted-foreground mt-1 text-xs">
          Department backlog is grouped automatically from TechHub&apos;s
          Organization Units via assigned approvers.
        </p>
      </Card>
    );
  }

  const buildExportHref = (orgUnitId: string, format: "xlsx" | "csv") => {
    const params = new URLSearchParams({
      type: "department",
      format,
      range,
      orgUnitId,
    });
    if (formId) params.set("formId", formId);
    return `/api/workflow/analytics/export?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Department selector strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {departments.map((dept) => {
          const active = dept.orgUnitId === selectedDept?.orgUnitId;
          return (
            <button
              key={dept.orgUnitId}
              type="button"
              onClick={() => setSelectedId(dept.orgUnitId)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? "border-foreground bg-foreground/5 ring-foreground/20 ring-1"
                  : "bg-card hover:bg-muted/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold">
                  {dept.name}
                </span>
                <Building2 className="text-muted-foreground h-4 w-4 shrink-0" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums">
                  {dept.pendingCount}
                </span>
                <span className="text-muted-foreground text-xs">pending</span>
                {dept.criticalCount > 0 ? (
                  <span className="ml-auto text-xs font-medium text-rose-600 dark:text-rose-400">
                    {dept.criticalCount} critical
                  </span>
                ) : null}
              </div>
              <div className="text-muted-foreground mt-1 text-xs">
                Avg {formatBusinessDaysCompact(dept.avgBusinessDays)} ·{" "}
                {dept.assigneeCount} approver
                {dept.assigneeCount === 1 ? "" : "s"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected department detail */}
      {selectedDept ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1">
              <h3 className="text-foreground text-sm font-medium">
                {selectedDept.name}
              </h3>
              <p className="text-muted-foreground text-xs">
                {selectedDept.pendingCount} pending · Avg{" "}
                {formatSmartBusinessDays(selectedDept.avgBusinessDays)} · Max{" "}
                {formatSmartBusinessDays(selectedDept.maxBusinessDays)}
              </p>
              {selectedDept.managerName ? (
                <div className="text-muted-foreground flex items-center gap-2 pt-1 text-xs">
                  <span>
                    Department Manager:{" "}
                    <strong className="text-foreground">
                      {selectedDept.managerName}
                    </strong>
                  </span>
                  {selectedDept.managerEmail ? (
                    <ContactActions
                      email={selectedDept.managerEmail}
                      subject={`${selectedDept.name} pending workflow approvals (${selectedDept.pendingCount})`}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>

            <ExportMenu
              label="Export"
              options={[
                {
                  label: "Department Queue (XLSX)",
                  href: buildExportHref(selectedDept.orgUnitId, "xlsx"),
                },
                {
                  label: "Department Queue (CSV)",
                  href: buildExportHref(selectedDept.orgUnitId, "csv"),
                },
              ]}
            />
          </Card>

          {stepGroups.map((group) => {
            const isExpanded = Boolean(expandedSteps[group.stepName]);
            const visibleItems = isExpanded
              ? group.items
              : group.items.slice(0, DEPT_STEP_PREVIEW_LIMIT);
            const hiddenCount = group.items.length - visibleItems.length;
            return (
              <Card key={group.stepName} className="overflow-hidden p-0">
                <div className="bg-muted/30 flex items-center justify-between border-b px-5 py-3">
                  <div>
                    <h4 className="text-sm font-semibold">{group.stepName}</h4>
                    <p className="text-muted-foreground text-xs">
                      {group.items.length} pending · Avg{" "}
                      {formatBusinessDaysCompact(group.avgDays)}
                    </p>
                  </div>
                </div>
                <div className="divide-y">
                  {visibleItems.map((item) => {
                    const sev = classifyEntrySeverity(item.businessDays);
                    return (
                      <div
                        key={item.stepInstanceId}
                        className={`hover:bg-muted/30 flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors ${severityBorderClass(sev)}`}
                      >
                        <div className="min-w-[200px] flex-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewRequestId(item.requestId)
                              }
                              className="font-mono font-semibold hover:underline"
                            >
                              {item.referenceNumber}
                            </button>
                            <SeverityBadge severity={sev} />
                          </div>
                          <div className="text-muted-foreground text-xs">
                            {item.formName} · Requested by {item.requesterName}
                          </div>
                        </div>

                        <div className="min-w-[140px] text-xs">
                          <div className="font-semibold">
                            {formatSmartBusinessDays(item.businessDays)}
                          </div>
                          <div className="text-muted-foreground">
                            since {formatRiyadhDateTime(item.activatedAt)}
                          </div>
                        </div>

                        <div className="min-w-[160px] text-xs">
                          <UserQuickList
                            users={item.assignees.map((a) => ({
                              id: a.userId,
                              name: a.name,
                            }))}
                            max={2}
                          />
                        </div>

                        <Link
                          href={`/workflows/requests/${item.requestId}`}
                          className="text-muted-foreground hover:text-foreground inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    );
                  })}
                </div>
                {hiddenCount > 0 || isExpanded ? (
                  <div className="bg-muted/20 border-t px-5 py-2 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSteps((prev) => ({
                          ...prev,
                          [group.stepName]: !isExpanded,
                        }))
                      }
                      className="text-muted-foreground hover:text-foreground text-xs font-medium"
                    >
                      {isExpanded
                        ? "Show fewer"
                        : `Show all ${group.items.length} pending (+${hiddenCount} more)`}
                    </button>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : null}

      <RequestPreviewDrawer
        requestId={previewRequestId}
        onClose={() => setPreviewRequestId(null)}
      />
    </div>
  );
}
