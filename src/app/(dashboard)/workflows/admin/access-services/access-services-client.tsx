"use client";

import { useState, useTransition, useEffect } from "react";

import {
  ListFooter,
  ListSearchInput,
  useListControls,
} from "@/components/ui/list-controls";
import { toast } from "sonner";
import type { AccessServiceData } from "@/core/repositories/workflow/access-service.repository.interface";
import type { AccessServiceRole } from "@/generated/prisma";
import {
  createAccessServiceAction,
  updateAccessServiceAction,
  toggleAccessServiceStatusAction,
  importAccessServicesAction,
  listActiveUsersForAssigneeAction,
} from "@/interface-adapters/controllers/access-service.controller";
import type { ActiveUserOption } from "@/interface-adapters/controllers/access-service.controller";
import { PeoplePicker } from "@/components/workflows/people-picker";

/** What the viewer may change; the server enforces the same permissions. */
export interface AccessServicePermissions {
  /** Add a service (workflows-access-services:create). */
  create: boolean;
  /** Edit a service and its people (workflows-access-services:update). */
  update: boolean;
  /** Activate/deactivate and bulk import (workflows-access-services:manage). */
  manage: boolean;
}

interface Props {
  initialServices: AccessServiceData[];
  can: AccessServicePermissions;
}

const ROLE_LABELS: Record<AccessServiceRole, string> = {
  OWNER: "Owner",
  CYBERSECURITY: "Cybersecurity",
  IMPLEMENTER: "Implementer",
};

function Badge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        active ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

/** A service is found by its name, slug, or the people on it. */
function serviceSearchText(svc: AccessServiceData) {
  return [
    svc.name,
    svc.slug,
    svc.isActive ? "active" : "inactive",
    (svc.assignees ?? []).map((a) => [a.userName, a.userEmail]),
  ];
}

/** People who already have an account go by user id; the rest by person id. */
function toAssignee(user: ActiveUserOption, role: AccessServiceRole) {
  return user.userId
    ? { userId: user.userId, role }
    : { personId: user.personId ?? undefined, role };
}

// ─── Main Component ───────────────────────────────────────────────────────────

/**
 * Build a URL/API-safe identifier from a display name.
 *
 * Only a-z0-9 survive, so a name with no Latin characters (an Arabic-only
 * service name, for instance) yields an empty string; callers must handle
 * that rather than assume a slug always comes back.
 */
function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function AccessServicesClient({ initialServices, can }: Props) {
  const [services, setServices] =
    useState<AccessServiceData[]>(initialServices);
  const list = useListControls(services, { text: serviceSearchText });
  const [editingService, setEditingService] =
    useState<AccessServiceData | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  // The slug is derived from the name and stays hidden unless someone opts in.
  // Once edited by hand, typing in Name must stop overwriting that choice.
  const [showSlugField, setShowSlugField] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [requireManagerApproval, setRequireManagerApproval] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [ownerUsers, setOwnerUsers] = useState<ActiveUserOption[]>([]);
  const [cyberUsers, setCyberUsers] = useState<ActiveUserOption[]>([]);
  const [implUsers, setImplUsers] = useState<ActiveUserOption[]>([]);

  // User list for selectors
  const [allUsers, setAllUsers] = useState<ActiveUserOption[]>([]);
  const [usersLoaded, setUsersLoaded] = useState(false);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [dryRunResult, setDryRunResult] = useState<{
    errors: Array<{ row: number; column?: string; message: string }>;
    warnings?: Array<{ row: number; column?: string; message: string }>;
    importedCount: number;
    created?: number;
    updated?: number;
    newAccounts?: number;
    contentHash?: string;
  } | null>(null);
  const [importReading, setImportReading] = useState(false);
  const [importPending, startImportTransition] = useTransition();

  // Load users once when sheet opens
  useEffect(() => {
    if (showForm && !usersLoaded) {
      listActiveUsersForAssigneeAction().then((res) => {
        if (res.success && res.data) {
          setAllUsers(res.data);
          setUsersLoaded(true);
        }
      });
    }
  }, [showForm, usersLoaded]);

  function makeUserOptions(
    svc: AccessServiceData,
    role: AccessServiceRole,
  ): ActiveUserOption[] {
    return (svc.assignees ?? [])
      .filter((a) => a.role === role)
      .map((a) => ({
        id: a.userId,
        personId: null,
        userId: a.userId,
        name: a.userName,
        email: a.userEmail,
      }));
  }

  function openCreate() {
    setEditingService(null);
    setName("");
    setSlug("");
    setShowSlugField(false);
    setSlugTouched(false);
    setDescription("");
    setRequireManagerApproval(false);
    setInstructions("");
    setOwnerUsers([]);
    setCyberUsers([]);
    setImplUsers([]);
    setShowForm(true);
  }

  function openEdit(svc: AccessServiceData) {
    setEditingService(svc);
    setName(svc.name);
    setSlug(svc.slug);
    // An existing slug is part of the record's identity, so never auto-rewrite it.
    setShowSlugField(false);
    setSlugTouched(true);
    setDescription(svc.description ?? "");
    setRequireManagerApproval(svc.requireManagerApproval);
    setInstructions(svc.instructions ?? "");
    setOwnerUsers(makeUserOptions(svc, "OWNER"));
    setCyberUsers(makeUserOptions(svc, "CYBERSECURITY"));
    setImplUsers(makeUserOptions(svc, "IMPLEMENTER"));
    setShowForm(true);
  }

  function handleSave() {
    startTransition(async () => {
      const assignees = [
        ...ownerUsers.map((u) => toAssignee(u, "OWNER")),
        ...cyberUsers.map((u) => toAssignee(u, "CYBERSECURITY")),
        ...implUsers.map((u) => toAssignee(u, "IMPLEMENTER")),
      ];

      const result = editingService
        ? await updateAccessServiceAction(editingService.id, {
            name,
            slug,
            description: description || null,
            requireManagerApproval,
            instructions: instructions || null,
            assignees,
          })
        : await createAccessServiceAction({
            name,
            slug,
            description: description || null,
            requireManagerApproval,
            instructions: instructions || null,
            assignees,
          });

      if (result.success && result.data) {
        setServices((prev) =>
          editingService
            ? prev.map((s) => (s.id === editingService.id ? result.data! : s))
            : [...prev, result.data!],
        );
        toast.success(editingService ? "Service updated" : "Service created");
        setShowForm(false);
      } else {
        toast.error(
          (result as { success: false; error: string }).error ??
            "An error occurred",
        );
      }
    });
  }

  function handleToggleStatus(svc: AccessServiceData) {
    startTransition(async () => {
      const result = await toggleAccessServiceStatusAction(
        svc.id,
        !svc.isActive,
      );
      if (result.success && result.data) {
        setServices((prev) =>
          prev.map((s) => (s.id === svc.id ? result.data! : s)),
        );
        toast.success(
          result.data.isActive ? "Service activated" : "Service deactivated",
        );
      } else {
        toast.error("Failed to update status");
      }
    });
  }

  /** Excel sheets are turned into CSV here; the server only ever parses CSV. */
  async function pickImportFile(file: File | null) {
    setDryRunResult(null);
    if (!file || !/\.xlsx?$/i.test(file.name)) {
      setImportFile(file);
      return;
    }
    setImportReading(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error("empty workbook");
      const csvLines: string[] = [];
      sheet.eachRow((row) => {
        const values = Array.isArray(row.values) ? row.values.slice(1) : [];
        const line = values
          .map((cell) => {
            const str = cell === null || cell === undefined ? "" : String(cell);
            return str.includes(",") || str.includes('"') || str.includes("\n")
              ? `"${str.replace(/"/g, '""')}"`
              : str;
          })
          .join(",");
        if (line.trim().length > 0) csvLines.push(line);
      });
      const csv = csvLines.join("\n");
      setImportFile(
        new File([csv], file.name.replace(/\.xlsx?$/i, ".csv"), {
          type: "text/csv",
        }),
      );
    } catch {
      setImportFile(null);
      toast.error("Couldn't read that Excel file.");
    } finally {
      setImportReading(false);
    }
  }

  function handleDryRun() {
    if (!importFile) return;
    startImportTransition(async () => {
      const fd = new FormData();
      fd.append("file", importFile);
      const result = await importAccessServicesAction(fd, { dryRun: true });
      if (result.success && result.data) {
        setDryRunResult(result.data);
        if (result.data.errors.length === 0) {
          toast.success(
            `Ready: ${result.data.created ?? 0} new, ${result.data.updated ?? 0} updated` +
              (result.data.newAccounts
                ? ` · ${result.data.newAccounts} new TechHub accounts`
                : "") +
              (result.data.warnings?.length
                ? ` · ${result.data.warnings.length} to check`
                : ""),
          );
        } else {
          toast.error(`Dry run found ${result.data.errors.length} error(s)`);
        }
      } else {
        toast.error("Dry run failed");
      }
    });
  }

  function handleConfirmImport() {
    if (!importFile || !dryRunResult?.contentHash) return;
    startImportTransition(async () => {
      const fd = new FormData();
      fd.append("file", importFile);
      const result = await importAccessServicesAction(fd, {
        dryRun: false,
        confirmedHash: dryRunResult.contentHash,
      });
      if (result.success && result.data) {
        toast.success(
          `Imported ${result.data.importedCount} services (${result.data.created ?? 0} new, ${result.data.updated ?? 0} updated)`,
        );
        setDryRunResult(null);
        setImportFile(null);
        window.location.reload();
      } else {
        toast.error("Import failed");
      }
    });
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Access Services</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage the IT access service catalog used in workflow forms.
          </p>
        </div>
        {can.create && (
          <div className="flex gap-2">
            <button
              onClick={openCreate}
              className="bg-primary text-primary-foreground inline-flex items-center rounded-md px-3 py-2 text-sm"
            >
              Add Service
            </button>
          </div>
        )}
      </div>

      {/* Bulk import: only with the manage permission. */}
      {can.manage && (
        <>
          {/* Bulk import: the template CSV, or the business sheet in Excel */}
          <div className="space-y-3 rounded-lg border p-4">
            <div>
              <h2 className="text-sm font-medium">
                Bulk Import (Excel or CSV)
              </h2>
              <p className="text-muted-foreground mt-1 text-xs">
                One row per service: <b>Title</b>, <b>Service Owner</b>,{" "}
                <b>Cybersecurity Owner</b>, <b>Service Implementer</b>, and
                optionally <b>Manager Approval</b> (Yes/No). People by full name
                as in Persons, several separated by commas. Existing services
                (same title) are updated and their people replaced; new ones
                start with manager approval on.{" "}
                <a
                  href="/api/workflow/admin/access-services/template"
                  download
                  className="text-foreground font-medium underline underline-offset-2"
                >
                  Download the Excel template
                </a>
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) =>
                  void pickImportFile(e.target.files?.[0] ?? null)
                }
                className="text-sm"
              />
              <button
                onClick={handleDryRun}
                disabled={!importFile || importPending || importReading}
                className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
              >
                {importReading ? "Reading…" : "Validate"}
              </button>
              {dryRunResult && dryRunResult.errors.length === 0 && (
                <button
                  onClick={handleConfirmImport}
                  disabled={importPending}
                  className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  Confirm import ({dryRunResult.created ?? 0} new,{" "}
                  {dryRunResult.updated ?? 0} updated)
                </button>
              )}
            </div>
            {dryRunResult &&
            dryRunResult.errors.length === 0 &&
            (dryRunResult.newAccounts ?? 0) > 0 ? (
              <p className="text-muted-foreground text-sm">
                {`${dryRunResult.newAccounts} people in the sheet haven't signed in to TechHub yet. Confirming creates their accounts (Viewer role) so they can be assigned; their Microsoft sign-in links to it.`}
              </p>
            ) : null}
            {dryRunResult && dryRunResult.errors.length > 0 && (
              <ul className="text-destructive space-y-1 text-sm">
                {dryRunResult.errors.map((e, i) => (
                  <li key={i}>
                    Row {e.row}
                    {e.column ? ` · ${e.column}` : ""}: {e.message}
                  </li>
                ))}
              </ul>
            )}
            {dryRunResult && (dryRunResult.warnings?.length ?? 0) > 0 && (
              <details
                open={dryRunResult.errors.length === 0}
                className="rounded-md border border-amber-300/60 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              >
                <summary className="cursor-pointer font-medium">
                  {`${dryRunResult.warnings!.length} to check — the import can go ahead, but these people won't be assigned`}
                </summary>
                <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                  {dryRunResult.warnings!.map((w, i) => (
                    <li key={i}>
                      Row {w.row}
                      {w.column ? ` · ${w.column}` : ""}: {w.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="text-muted-foreground text-right text-xs">
              <a
                href="/api/workflow/admin/access-services/export"
                download
                className="hover:text-foreground underline-offset-2 hover:underline"
              >
                Export current services (Excel)
              </a>
            </p>
          </div>
        </>
      )}

      {/* Service Table */}
      {services.length > 0 ? (
        <ListSearchInput
          controls={list}
          placeholder="Search services, slugs or people…"
        />
      ) : null}
      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Name</th>
              <th className="px-4 py-3 text-left font-medium">Slug</th>
              <th className="px-4 py-3 text-left font-medium">Status</th>
              <th className="px-4 py-3 text-left font-medium">
                Manager Approval
              </th>
              <th className="px-4 py-3 text-left font-medium">Roles</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {services.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="text-muted-foreground px-4 py-8 text-center"
                >
                  No access services yet. Add one or import from CSV.
                </td>
              </tr>
            )}
            {services.length > 0 && list.matchCount === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="text-muted-foreground px-4 py-8 text-center"
                >
                  No services match “{list.query.trim()}”.
                </td>
              </tr>
            )}
            {list.pageRows.map((svc) => (
              <tr key={svc.id} className="hover:bg-muted/20">
                <td className="px-4 py-3 font-medium">{svc.name}</td>
                <td className="text-muted-foreground px-4 py-3 font-mono text-xs">
                  {svc.slug}
                </td>
                <td className="px-4 py-3">
                  <Badge active={svc.isActive} />
                </td>
                <td className="px-4 py-3">
                  {svc.requireManagerApproval ? "Yes" : "No"}
                </td>
                <td className="px-4 py-3">
                  <span className="text-muted-foreground text-xs">
                    {(
                      [
                        "OWNER",
                        "CYBERSECURITY",
                        "IMPLEMENTER",
                      ] as AccessServiceRole[]
                    )
                      .map(
                        (role) =>
                          `${ROLE_LABELS[role]}: ${(svc.assignees ?? []).filter((a) => a.role === role).length}`,
                      )
                      .join(" | ")}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    {can.update && (
                      <button
                        onClick={() => openEdit(svc)}
                        className="rounded border px-2 py-1 text-xs"
                      >
                        Edit
                      </button>
                    )}
                    {can.manage && (
                      <button
                        onClick={() => handleToggleStatus(svc)}
                        disabled={isPending}
                        className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                      >
                        {svc.isActive ? "Deactivate" : "Activate"}
                      </button>
                    )}
                    {!can.update && !can.manage && (
                      <span className="text-muted-foreground text-xs">
                        View only
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ListFooter controls={list} />

      {/* Side sheet backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity duration-300 ${showForm ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={() => setShowForm(false)}
      />

      {/* Side sheet panel */}
      <div
        className={`bg-card fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col shadow-2xl transition-transform duration-300 ease-in-out ${showForm ? "translate-x-0" : "translate-x-full"}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-base font-semibold">
            {editingService ? "Edit Service" : "Create Service"}
          </h2>
          <button
            onClick={() => setShowForm(false)}
            className="text-muted-foreground hover:text-foreground rounded p-1 transition-colors"
            aria-label="Close"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <div>
            <label className="text-sm font-medium">Name *</label>
            <input
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);

                if (slugTouched) return;

                const generated = slugify(nextName);
                setSlug(generated);

                // slugify keeps only a-z0-9, so a name written entirely in
                // Arabic yields an empty slug. Saving is blocked on an empty
                // slug, so surface the field instead of leaving the user with
                // a disabled button and no explanation.
                if (nextName.trim() && !generated) {
                  setShowSlugField(true);
                }
              }}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>

          {showSlugField ? (
            <div>
              <label className="text-sm font-medium">Slug *</label>
              <input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(slugify(e.target.value));
                }}
                placeholder="e.g. email-access"
                className="mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm"
              />
              <p className="text-muted-foreground mt-1 text-xs">
                {name.trim() && !slug
                  ? "Could not build an identifier from this name — please type one using English letters, numbers and hyphens."
                  : "Used in links and APIs. Lowercase letters, numbers and hyphens only."}
              </p>
            </div>
          ) : (
            name.trim() && (
              <p className="text-muted-foreground text-xs">
                Identifier:{" "}
                <span className="text-foreground font-mono">{slug}</span>
                <button
                  type="button"
                  onClick={() => setShowSlugField(true)}
                  className="text-primary ml-2 underline underline-offset-2"
                >
                  Edit
                </button>
              </p>
            )
          )}
          <div>
            <label className="text-sm font-medium">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="req-mgr"
              checked={requireManagerApproval}
              onChange={(e) => setRequireManagerApproval(e.target.checked)}
              className="h-4 w-4"
            />
            <label htmlFor="req-mgr" className="text-sm">
              Requires manager approval
            </label>
          </div>
          <div>
            <label className="text-sm font-medium">Instructions</label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-5 pt-1">
            <PeoplePicker
              label="Owner"
              allUsers={allUsers}
              selected={ownerUsers}
              onChange={setOwnerUsers}
            />
            <PeoplePicker
              label="Cybersecurity Approver"
              allUsers={allUsers}
              selected={cyberUsers}
              onChange={setCyberUsers}
            />
            <PeoplePicker
              label="Implementer"
              allUsers={allUsers}
              selected={implUsers}
              onChange={setImplUsers}
            />
          </div>

          <p className="text-muted-foreground text-xs">
            Saving with empty role columns is allowed — assignees can be added
            later.
          </p>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t px-6 py-4">
          <button
            onClick={() => setShowForm(false)}
            className="rounded-md border px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isPending || !name || !slug}
            className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
