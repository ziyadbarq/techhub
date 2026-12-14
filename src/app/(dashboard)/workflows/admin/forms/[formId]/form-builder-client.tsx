"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Eye,
  EyeOff,
  GitBranch,
  GripVertical,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";

import { confirm } from "@/components/ui/confirm-dialog";
import { FormRenderer } from "@/components/workflows/form-renderer";
import { FormAiAssistant } from "@/components/workflows/form-ai-assistant";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import {
  FIELD_TYPE_GROUPS,
  FIELD_TYPE_META,
  fieldKeyFromLabel,
  fieldTypeMeta,
  renameFieldRefs,
} from "./field-types";
import { LaunchPath, type LaunchStep } from "./launch-path";
import {
  INPUT_EXCLUDED,
  snapshotOf,
  uniqueKey,
  type FieldDef,
  type FieldStateValue,
  type Form,
  type Snapshot,
  type WorkflowOption,
} from "./form-builder.types";
import { SettingsTab, TabButton } from "./form-builder-settings-tab";
import { FieldEditor } from "./form-builder-field-editors";

export function FormBuilderClient({
  form,
  siblingForms = [],
  workflows = [],
  accessServiceNames = [],
}: {
  form: Form;
  siblingForms?: Array<{ id: string; name: string }>;
  workflows?: WorkflowOption[];
  /** Catalog services, so a LOOKUP field can point at them. */
  accessServiceNames?: string[];
}) {
  const router = useRouter();
  const [fields, setFields] = useState<FieldDef[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [perStepFieldState, setPerStepFieldState] = useState<
    Record<string, Record<string, FieldStateValue>>
  >({});
  const [saved, setSaved] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [workflowDefinitionId, setWorkflowDefinitionId] = useState<string>(
    form.workflowDefinition.id,
  );
  const [tab, setTab] = useState<"editor" | "preview" | "settings">("editor");
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  /** Bumped when the author picks a field, so its editor starts fresh. */
  const [selection, setSelection] = useState(0);
  const selectField = (key: string | null) => {
    setSelectedFieldKey(key);
    setSelection((n) => n + 1);
  };
  const [paletteQuery, setPaletteQuery] = useState("");
  /** Fields added in this session: their key follows the label until published. */
  const [freshKeys, setFreshKeys] = useState<ReadonlySet<string>>(new Set());

  // Form metadata edits
  const [name, setName] = useState(form.name);
  const [description, setDescription] = useState(form.description ?? "");
  const [isActive, setIsActive] = useState(form.isActive);
  const [refFormat, setRefFormat] = useState(form.referenceNumberFormat);

  async function changeWorkflow(nextId: string) {
    if (nextId === workflowDefinitionId) return;
    setBusy("workflow");
    setError(null);
    try {
      const res = await fetch(`/api/workflow/admin/forms/${form.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workflowDefinitionId: nextId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          body.message || body.error || "Could not change the approval path",
        );
      }
      setWorkflowDefinitionId(nextId);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  function reorderFields(srcKey: string, dstKey: string) {
    if (srcKey === dstKey) return;
    const srcIdx = fields.findIndex((f) => f.key === srcKey);
    const dstIdx = fields.findIndex((f) => f.key === dstKey);
    if (srcIdx === -1 || dstIdx === -1) return;
    const next = fields.slice();
    const [moved] = next.splice(srcIdx, 1);
    next.splice(dstIdx, 0, moved!);
    setFields(next.map((f, i) => ({ ...f, position: i + 1 })));
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(
          `/api/workflow/admin/forms/${form.id}/draft`,
        );
        if (!response.ok) throw new Error("The form couldn't be loaded.");
        const body = (await response.json()) as {
          draft: {
            schemaJson: {
              fields?: FieldDef[];
              perStepFieldState?: Record<
                string,
                Record<string, FieldStateValue>
              >;
            };
          };
        };
        if (!cancelled) {
          const loadedFields = body.draft.schemaJson.fields ?? [];
          const loadedState = body.draft.schemaJson.perStepFieldState ?? {};
          setFields(loadedFields);
          setPerStepFieldState(loadedState);
          setSaved(
            snapshotOf({
              fields: loadedFields,
              perStepFieldState: loadedState,
            }),
          );
          setLoaded(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form.id]);

  const current = snapshotOf({ fields, perStepFieldState });
  const dirty = loaded && current !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const publishedSnapshot = useMemo(() => {
    const schema = form.publishedVersion?.schemaJson as
      Partial<Snapshot> | undefined;
    return schema
      ? snapshotOf({
          fields: schema.fields ?? [],
          perStepFieldState: schema.perStepFieldState ?? {},
        })
      : null;
  }, [form.publishedVersion]);
  const publishedKeys = useMemo(() => {
    const schema = form.publishedVersion?.schemaJson as
      Partial<Snapshot> | undefined;
    return new Set((schema?.fields ?? []).map((f) => f.key));
  }, [form.publishedVersion]);
  const unpublishedChanges =
    publishedSnapshot === null || current !== publishedSnapshot;

  const workflow = workflows.find((w) => w.id === workflowDefinitionId) ?? {
    id: workflowDefinitionId,
    name: form.workflowDefinition.name,
    publishedVersionNumber: null,
  };
  const inputFieldCount = fields.filter(
    (f) => !INPUT_EXCLUDED.has(f.type),
  ).length;
  const duplicateKeys =
    fields.length !== new Set(fields.map((f) => f.key)).size;
  const unlabelled = fields.filter(
    (f) => f.type !== "SECTION_HEADER" && !f.label.trim(),
  ).length;
  const optionless = fields.filter(
    (f) =>
      (f.type === "DROPDOWN" ||
        f.type === "RADIO" ||
        f.type === "MULTI_SELECT") &&
      !(
        Array.isArray(f.config?.options) &&
        (f.config?.options as unknown[]).length > 0
      ),
  );

  const formProblems = [
    inputFieldCount === 0 ? "Add at least one field employees fill in." : null,
    duplicateKeys
      ? "Two fields share the same key (Advanced → Field key)."
      : null,
    unlabelled ? `${unlabelled} field(s) have no label.` : null,
    optionless.length
      ? `“${optionless[0]!.label}” has no options to choose from.`
      : null,
  ].filter((p): p is string => p !== null);

  const isLive =
    !!form.publishedVersion &&
    !!workflow.publishedVersionNumber &&
    isActive &&
    !unpublishedChanges &&
    !dirty;

  const steps: LaunchStep[] = [
    {
      id: "details",
      title: "Details",
      state: name.trim() ? (description.trim() ? "done" : "todo") : "warning",
      detail: description.trim()
        ? "Name and description shown in Browse forms."
        : "Add a short description so employees pick the right form.",
      action: description.trim()
        ? undefined
        : { label: "Add description", onClick: () => setTab("settings") },
    },
    {
      id: "fields",
      title: "Fields",
      state:
        formProblems.length === 0
          ? "done"
          : inputFieldCount === 0
            ? "todo"
            : "warning",
      detail:
        formProblems[0] ??
        `${inputFieldCount} field${inputFieldCount === 1 ? "" : "s"} to fill in.`,
      action:
        tab !== "editor"
          ? { label: "Edit fields", onClick: () => setTab("editor") }
          : undefined,
    },
    {
      id: "path",
      title: "Approval path",
      state: workflow.publishedVersionNumber ? "done" : "warning",
      detail: workflow.publishedVersionNumber
        ? `${workflow.name} (published).`
        : `${workflow.name} isn't published, so requests can't be submitted yet.`,
      action: {
        label: workflow.publishedVersionNumber
          ? "Open path"
          : "Open and publish the path",
        href: `/workflows/designer/${workflow.id}`,
      },
    },
    {
      id: "publish",
      title: "Publish",
      state: !form.publishedVersion
        ? "todo"
        : unpublishedChanges || dirty
          ? "warning"
          : isActive
            ? "done"
            : "warning",
      detail: !form.publishedVersion
        ? "Not published yet."
        : !isActive
          ? "Published, but the form is switched off in Settings."
          : unpublishedChanges || dirty
            ? `Changes not published yet. Live: v${form.publishedVersion.versionNumber}.`
            : `Version ${form.publishedVersion.versionNumber} is live.`,
    },
  ];

  const selectedField = fields.find((f) => f.key === selectedFieldKey) ?? null;

  function addField(type: string) {
    const meta = fieldTypeMeta(type);
    const label = meta.label;
    const newField: FieldDef = {
      key: uniqueKey(fields, fieldKeyFromLabel(label)),
      label,
      type,
      required: false,
      position: fields.length + 1,
    };
    setFields([...fields, newField]);
    setFreshKeys(new Set([...freshKeys, newField.key]));
    selectField(newField.key);
  }

  /** Rename a key and every place that refers to it. */
  function renameKey(list: FieldDef[], from: string, to: string): FieldDef[] {
    return list.map((f) => {
      const renamed = f.key === from ? { ...f, key: to } : f;
      return {
        ...renamed,
        visibilityRules: renameFieldRefs(renamed.visibilityRules, from, to),
        computedFormula: renameFieldRefs(renamed.computedFormula, from, to),
      };
    });
  }

  function updateField(originalKey: string, patch: Partial<FieldDef>) {
    let nextKey = patch.key ?? originalKey;
    // A brand-new field's key follows its label, so nobody has to invent one.
    if (
      patch.label !== undefined &&
      patch.key === undefined &&
      freshKeys.has(originalKey) &&
      !publishedKeys.has(originalKey)
    ) {
      const others = fields.filter((f) => f.key !== originalKey);
      nextKey = uniqueKey(others, fieldKeyFromLabel(patch.label));
    }
    let next = fields.map((f) =>
      f.key === originalKey ? { ...f, ...patch, key: originalKey } : f,
    );
    if (nextKey !== originalKey) {
      if (fields.some((f) => f.key === nextKey && f.key !== originalKey)) {
        setError(`Another field already uses the key “${nextKey}”.`);
        return;
      }
      next = renameKey(next, originalKey, nextKey);
      const nextState: Record<string, Record<string, FieldStateValue>> = {};
      for (const [step, byField] of Object.entries(perStepFieldState)) {
        const copy = { ...byField };
        if (originalKey in copy) {
          copy[nextKey] = copy[originalKey]!;
          delete copy[originalKey];
        }
        nextState[step] = copy;
      }
      setPerStepFieldState(nextState);
      if (freshKeys.has(originalKey)) {
        const fresh = new Set(freshKeys);
        fresh.delete(originalKey);
        fresh.add(nextKey);
        setFreshKeys(fresh);
      }
      setSelectedFieldKey(nextKey);
    }
    setFields(next);
  }

  async function deleteField(field: FieldDef) {
    if (
      publishedKeys.has(field.key) &&
      !(await confirm({
        title: `Remove “${field.label || field.key}”?`,
        message:
          "It disappears from new requests once you publish. Requests already submitted keep their answers.",
        confirmLabel: "Remove",
      }))
    )
      return;
    setFields(
      fields
        .filter((f) => f.key !== field.key)
        .map((f, i) => ({ ...f, position: i + 1 })),
    );
    if (selectedFieldKey === field.key) setSelectedFieldKey(null);
  }

  function moveField(key: string, dir: -1 | 1) {
    const idx = fields.findIndex((f) => f.key === key);
    if (idx === -1) return;
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    setFields(next.map((f, i) => ({ ...f, position: i + 1 })));
  }

  async function saveDraft(): Promise<boolean> {
    setBusy("save");
    setError(null);
    try {
      const response = await fetch(
        `/api/workflow/admin/forms/${form.id}/draft`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fields, perStepFieldState }),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body.message || body.error || "The draft couldn't be saved.",
        );
      }
      setSaved(current);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    const pathWarning = workflow.publishedVersionNumber
      ? ""
      : ` Note: the approval path “${workflow.name}” isn't published yet, so employees can't submit until it is.`;
    if (
      !(await confirm({
        title: form.publishedVersion
          ? "Publish these changes?"
          : "Publish this form?",
        message:
          "New requests use this version straight away. Requests already submitted keep the version they started with." +
          pathWarning,
        confirmLabel: "Publish",
      }))
    )
      return;
    if (!(await saveDraft())) return;
    setBusy("publish");
    setError(null);
    try {
      const response = await fetch(
        `/api/workflow/admin/forms/${form.id}/publish`,
        { method: "POST" },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body.message || body.error || "The form couldn't be published.",
        );
      }
      setFreshKeys(new Set());
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function saveMetadata(overrides?: { isActive?: boolean }) {
    setBusy("metadata");
    setError(null);
    const nextActive = overrides?.isActive ?? isActive;
    try {
      const response = await fetch(`/api/workflow/admin/forms/${form.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || null,
          isActive: nextActive,
          referenceNumberFormat: refFormat,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Save failed");
      }
      // Reflect server-confirmed state locally so the UI doesn't flicker.
      if (overrides?.isActive !== undefined) setIsActive(nextActive);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  if (!loaded)
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading the form…
      </p>
    );

  const query = paletteQuery.trim().toLowerCase();
  const paletteMatches = FIELD_TYPE_META.filter(
    (meta) =>
      !query ||
      meta.label.toLowerCase().includes(query) ||
      meta.hint.toLowerCase().includes(query),
  );
  const publishBlocked = formProblems.length > 0 || (form.isBuiltIn ?? false);
  const nothingToPublish =
    !!form.publishedVersion && !unpublishedChanges && !dirty;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs font-semibold tracking-[0.06em] uppercase">
            Request type
          </p>
          <h1 className="text-foreground mt-1 text-2xl font-semibold">
            {name || form.name}
          </h1>
          {description ? (
            <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
              {description}
            </p>
          ) : null}
          <p className="text-muted-foreground mt-2 text-xs">
            {dirty ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{" "}
                Unsaved changes
              </span>
            ) : (
              "All changes saved as a draft"
            )}
            {busy === "workflow" ? " · Changing the approval path…" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/workflows/admin/forms/${form.id}/notifications`}
            className="border-input hover:bg-muted inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium"
          >
            <Bell className="h-4 w-4" /> Notifications
          </Link>
          <Link
            href={`/workflows/admin/forms/${form.id}/people`}
            className="border-input hover:bg-muted inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium"
          >
            <Users className="h-4 w-4" /> People
          </Link>
          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            className="border-input hover:bg-muted inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium"
          >
            <Sparkles className="h-4 w-4" /> Draft with AI
          </button>
          <button
            type="button"
            onClick={() => void saveDraft()}
            disabled={!!busy || !dirty}
            className="border-input hover:bg-muted rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50"
          >
            {busy === "save" ? "Saving…" : "Save draft"}
          </button>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={!!busy || publishBlocked || nothingToPublish}
            title={
              publishBlocked
                ? (formProblems[0] ?? "Built-in forms can't be changed.")
                : nothingToPublish
                  ? "Everything is already published."
                  : undefined
            }
            className="bg-foreground text-background rounded-lg px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy === "publish" ? "Publishing…" : "Publish"}
          </button>
        </div>
      </header>

      <LaunchPath
        steps={steps}
        live={isLive}
        formId={form.id}
        formName={name || form.name}
      />

      {error ? (
        <div
          role="alert"
          className="rounded-lg bg-rose-100 px-4 py-3 text-sm text-rose-800 dark:bg-rose-400/15 dark:text-rose-300"
        >
          {error}
        </div>
      ) : null}

      {aiOpen ? (
        <FormAiAssistant
          existingFieldKeys={fields.map((f) => f.key)}
          formName={form.name}
          accessServiceNames={accessServiceNames}
          onClose={() => setAiOpen(false)}
          onApply={(result) => {
            // Replaces the canvas with what the user just reviewed. Still a
            // local draft — Save draft and Publish stay manual.
            setFields(
              result.fields.map((field, i) => ({
                key: field.key,
                label: field.label,
                type: field.type,
                required: field.required,
                position: i + 1,
                visibility: field.visibility,
                config: field.config,
              })),
            );
            setAiOpen(false);
          }}
        />
      ) : null}

      <div
        role="tablist"
        aria-label="Form sections"
        className="border-border flex gap-1 border-b"
      >
        {(
          [
            ["editor", "Fields"],
            ["preview", "Preview as employee"],
            ["settings", "Settings"],
          ] as const
        ).map(([key, label]) => (
          <TabButton key={key} active={tab === key} onClick={() => setTab(key)}>
            {label}
          </TabButton>
        ))}
      </div>

      {tab === "editor" ? (
        <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)_360px]">
          {/* Left: grouped field palette */}
          <aside className="border-border bg-card rounded-xl border p-3 lg:sticky lg:top-4">
            <h3 className="text-foreground px-1 text-sm font-semibold">
              Add a field
            </h3>
            <div className="relative mt-2">
              <Search className="text-muted-foreground absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
              <Input
                value={paletteQuery}
                onChange={(event) => setPaletteQuery(event.target.value)}
                placeholder="Search field types"
                aria-label="Search field types"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="mt-2 max-h-[calc(100vh-12rem)] space-y-3 overflow-y-auto pr-1">
              {FIELD_TYPE_GROUPS.map((group) => {
                const items = paletteMatches.filter(
                  (meta) => meta.group === group,
                );
                if (items.length === 0) return null;
                return (
                  <div key={group}>
                    <p className="text-muted-foreground px-1 pb-1 text-[11px] font-semibold tracking-[0.05em] uppercase">
                      {group}
                    </p>
                    <div className="space-y-0.5">
                      {items.map((meta) => {
                        const Icon = meta.icon;
                        return (
                          <button
                            key={meta.value}
                            type="button"
                            onClick={() => addField(meta.value)}
                            className="hover:bg-muted flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors"
                          >
                            <span className="border-border bg-card text-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-md border">
                              <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                            </span>
                            <span className="min-w-0">
                              <span className="text-foreground block text-xs font-medium">
                                {meta.label}
                              </span>
                              <span className="text-muted-foreground block truncate text-[11px]">
                                {meta.hint}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {paletteMatches.length === 0 ? (
                <p className="text-muted-foreground px-1 py-4 text-center text-xs">
                  No field type matches.
                </p>
              ) : null}
            </div>
          </aside>

          {/* Middle: the form as employees will fill it */}
          <section className="border-border bg-card rounded-xl border p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-foreground text-sm font-semibold">
                Fields{" "}
                <span className="text-muted-foreground ml-1 font-normal">
                  ({fields.length})
                </span>
              </h3>
              {fields.length > 1 ? (
                <span className="text-muted-foreground text-xs">
                  Drag to reorder
                </span>
              ) : null}
            </div>
            {fields.length === 0 ? (
              <div className="border-input mt-4 rounded-xl border border-dashed px-6 py-12 text-center">
                <p className="text-foreground text-sm font-semibold">
                  No fields yet
                </p>
                <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-xs leading-5">
                  Pick a field type on the left, or use “Draft with AI” to
                  describe the form in a sentence.
                </p>
              </div>
            ) : (
              <ol className="mt-3 space-y-1.5">
                {fields.map((f, i) => {
                  const meta = fieldTypeMeta(f.type);
                  const Icon = meta.icon;
                  const selected = selectedFieldKey === f.key;
                  const hasLogic = !!f.visibilityRules;
                  if (f.type === "SECTION_HEADER") {
                    return (
                      <li
                        key={f.key}
                        draggable
                        onDragStart={(e) => {
                          setDragKey(f.key);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragKey && dragKey !== f.key)
                            setDragOverKey(f.key);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragKey) reorderFields(dragKey, f.key);
                          setDragKey(null);
                          setDragOverKey(null);
                        }}
                        onDragEnd={() => {
                          setDragKey(null);
                          setDragOverKey(null);
                        }}
                        className={cn(
                          "group flex items-center gap-2 rounded-lg px-1 pt-3 pb-1",
                          dragOverKey === f.key && "ring-foreground/20 ring-2",
                        )}
                      >
                        <GripVertical
                          className="text-muted-foreground h-4 w-4 cursor-grab"
                          aria-hidden
                        />
                        <button
                          type="button"
                          onClick={() => selectField(f.key)}
                          className={cn(
                            "text-foreground flex-1 truncate border-b pb-1 text-left text-xs font-semibold tracking-[0.05em] uppercase",
                            selected ? "border-foreground" : "border-border",
                          )}
                        >
                          {f.label || "Untitled section"}
                        </button>
                        <FieldRowActions
                          index={i}
                          count={fields.length}
                          onMove={(dir) => moveField(f.key, dir)}
                          onDelete={() => void deleteField(f)}
                        />
                      </li>
                    );
                  }
                  return (
                    <li
                      key={f.key}
                      draggable
                      onDragStart={(e) => {
                        setDragKey(f.key);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragKey && dragKey !== f.key) setDragOverKey(f.key);
                      }}
                      onDragLeave={() => {
                        if (dragOverKey === f.key) setDragOverKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragKey) reorderFields(dragKey, f.key);
                        setDragKey(null);
                        setDragOverKey(null);
                      }}
                      onDragEnd={() => {
                        setDragKey(null);
                        setDragOverKey(null);
                      }}
                      className={cn(
                        "group flex items-center gap-2 rounded-lg border px-2 py-2 transition",
                        selected
                          ? "border-foreground bg-muted/60"
                          : "border-border hover:border-input",
                        dragKey === f.key && "opacity-40",
                        dragOverKey === f.key && "ring-foreground/20 ring-2",
                      )}
                    >
                      <GripVertical
                        className="text-muted-foreground h-4 w-4 shrink-0 cursor-grab"
                        aria-hidden
                      />
                      <button
                        type="button"
                        onClick={() => selectField(f.key)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span className="bg-muted text-foreground flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
                          <Icon className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-foreground block truncate text-sm font-medium">
                            {f.label || (
                              <span className="text-amber-700 dark:text-amber-300">
                                No label
                              </span>
                            )}
                            {f.required ? (
                              <span className="text-destructive ml-0.5">*</span>
                            ) : null}
                          </span>
                          <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                            {meta.label}
                            {f.visibility === "HIDDEN" ? (
                              <span className="inline-flex items-center gap-1">
                                <EyeOff className="h-3 w-3" /> Hidden
                              </span>
                            ) : f.visibility === "ADMINISTRATIVE" ? (
                              <span className="inline-flex items-center gap-1">
                                <ShieldCheck className="h-3 w-3" /> Reviewers
                                only
                              </span>
                            ) : null}
                            {hasLogic ? (
                              <span className="inline-flex items-center gap-1">
                                <GitBranch className="h-3 w-3" /> Shown when…
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                      <FieldRowActions
                        index={i}
                        count={fields.length}
                        onMove={(dir) => moveField(f.key, dir)}
                        onDelete={() => void deleteField(f)}
                      />
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Right: field settings */}
          <aside className="border-border bg-card rounded-xl border p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {selectedField ? (
              <>
                <div className="flex items-center gap-2">
                  {(() => {
                    const Icon = fieldTypeMeta(selectedField.type).icon;
                    return <Icon className="text-muted-foreground h-4 w-4" />;
                  })()}
                  <h3 className="text-foreground text-sm font-semibold">
                    {fieldTypeMeta(selectedField.type).label}
                  </h3>
                </div>
                <FieldEditor
                  key={selection}
                  field={selectedField}
                  onChange={(patch) => updateField(selectedField.key, patch)}
                  fieldList={fields}
                  siblingForms={siblingForms}
                />
              </>
            ) : (
              <div className="py-6 text-center">
                <Eye className="text-muted-foreground mx-auto h-5 w-5" />
                <p className="text-foreground mt-2 text-sm font-semibold">
                  Select a field
                </p>
                <p className="text-muted-foreground mt-1 text-xs leading-5">
                  Change its label, make it required, or show it only when
                  another answer matches.
                </p>
              </div>
            )}
          </aside>
        </div>
      ) : tab === "preview" ? (
        <div className="border-border bg-card mx-auto max-w-3xl rounded-xl border p-6">
          <p className="text-muted-foreground text-xs">
            What an employee sees when filling it in (read-only).
          </p>
          <h2 className="text-foreground mt-3 text-xl font-semibold">
            {name || form.name}
          </h2>
          {description ? (
            <p className="text-muted-foreground mt-1 text-sm">{description}</p>
          ) : null}
          <div className="mt-5">
            <FormRenderer
              schema={{ fields: fields as never }}
              values={{}}
              onChange={() => {}}
              disabled
            />
          </div>
        </div>
      ) : (
        <SettingsTab
          name={name}
          setName={setName}
          description={description}
          setDescription={setDescription}
          isActive={isActive}
          setIsActive={setIsActive}
          refFormat={refFormat}
          setRefFormat={setRefFormat}
          isBuiltIn={form.isBuiltIn ?? false}
          publishedVersionNumber={form.publishedVersion?.versionNumber ?? null}
          fieldCount={fields.length}
          requestCount={form._count?.requests ?? 0}
          versionCount={form._count?.versions ?? 0}
          onSave={saveMetadata}
          busy={busy === "metadata"}
          workflows={workflows}
          workflowId={workflowDefinitionId}
          onChangeWorkflow={(id) => void changeWorkflow(id)}
          workflowBusy={busy === "workflow"}
        />
      )}
    </div>
  );
}

function FieldRowActions({
  index,
  count,
  onMove,
  onDelete,
}: {
  index: number;
  count: number;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <button
        type="button"
        onClick={() => onMove(-1)}
        disabled={index === 0}
        aria-label="Move up"
        className="text-muted-foreground hover:text-foreground rounded p-1 disabled:opacity-30"
      >
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onMove(1)}
        disabled={index === count - 1}
        aria-label="Move down"
        className="text-muted-foreground hover:text-foreground rounded p-1 disabled:opacity-30"
      >
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label="Remove field"
        className="text-muted-foreground hover:text-destructive rounded p-1"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
