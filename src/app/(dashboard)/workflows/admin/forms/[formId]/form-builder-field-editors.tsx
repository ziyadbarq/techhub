"use client";

import { useState } from "react";
import { fieldKeyFromLabel } from "./field-types";
import {
  FIELD_TYPES,
  type FieldDef,
  type FieldVisibility,
  type MatrixColumn,
  type MatrixRow,
  type RepeaterSubField,
} from "./form-builder.types";
import { ConditionalLogicEditor } from "./form-builder-logic-editor";

export function FieldEditor({
  field,
  onChange,
  fieldList = [],
  siblingForms = [],
}: {
  field: FieldDef;
  onChange: (patch: Partial<FieldDef>) => void;
  fieldList?: FieldDef[];
  siblingForms?: Array<{ id: string; name: string }>;
}) {
  const optionsString = Array.isArray(
    (field.config as { options?: unknown })?.options,
  )
    ? ((field.config as { options: string[] }).options ?? []).join("\n")
    : "";

  function patchConfig(patch: Record<string, unknown>) {
    onChange({ config: { ...(field.config ?? {}), ...patch } });
  }

  return (
    <div className="mt-3 space-y-3 text-xs">
      <label className="block">
        <span className="text-muted-foreground">
          {field.type === "SECTION_HEADER"
            ? "Section title"
            : "Question / label"}
        </span>
        <input
          value={field.label}
          onChange={(e) => onChange({ label: e.target.value })}
          className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
        />
      </label>
      <label className="block">
        <span className="text-muted-foreground">Type</span>
        <select
          value={field.type}
          onChange={(e) => onChange({ type: e.target.value })}
          className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
        >
          {FIELD_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={field.required ?? false}
          onChange={(e) => onChange({ required: e.target.checked })}
          className="custom-checkbox"
        />
        <span className="text-muted-foreground">Required</span>
      </label>

      {/* Form-level visibility (PRD §4.5 — distinct from per-step state) */}
      <div className="border-border bg-muted space-y-1.5 rounded-md border p-3">
        <p className="text-muted-foreground">Visibility</p>
        {(
          [
            {
              value: "VISIBLE",
              label: "Visible",
              hint: "Default — shown when filling the form.",
            },
            {
              value: "HIDDEN",
              label: "Hidden",
              hint: "Hidden everywhere, but value can be set programmatically (computed, automation, default).",
            },
            {
              value: "ADMINISTRATIVE",
              label: "Administrative",
              hint: "Only visible on the request page when reviewing — not when submitting.",
            },
          ] as const
        ).map((opt) => {
          const current = field.visibility ?? "VISIBLE";
          const checked = current === opt.value;
          return (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 transition ${
                checked
                  ? "border-brand-accent bg-warning/15"
                  : "border-border bg-card hover:border-input"
              }`}
            >
              <input
                type="radio"
                name={`vis_${field.key}`}
                checked={checked}
                onChange={() =>
                  onChange({
                    visibility:
                      opt.value === "VISIBLE"
                        ? undefined
                        : (opt.value as FieldVisibility),
                  })
                }
                className="mt-1 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-foreground text-sm font-medium">
                  {opt.label}
                </p>
                <p className="text-muted-foreground text-[11px]">{opt.hint}</p>
              </div>
            </label>
          );
        })}
      </div>

      {/* Data source selector for LOOKUP */}
      {field.type === "LOOKUP" && (
        <label className="block">
          <span className="text-muted-foreground">Data source</span>
          <select
            value={(field.config?.dataSource as string | undefined) ?? "static"}
            onChange={(e) => patchConfig({ dataSource: e.target.value })}
            className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
          >
            <option value="static">Static options</option>
            <option value="ACCESS_SERVICES">Access Services catalog</option>
          </select>
        </label>
      )}

      {/* Options (DROPDOWN, MULTI_SELECT, or LOOKUP with static data source) */}
      {(field.type === "DROPDOWN" ||
        field.type === "RADIO" ||
        field.type === "MULTI_SELECT" ||
        (field.type === "LOOKUP" &&
          (field.config?.dataSource ?? "static") === "static")) && (
        <label className="block">
          <span className="text-muted-foreground">Options (one per line)</span>
          <textarea
            value={optionsString}
            onChange={(e) =>
              patchConfig({
                options: e.target.value
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            rows={4}
            className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
          />
        </label>
      )}

      {/* Info text for LOOKUP[ACCESS_SERVICES] */}
      {field.type === "LOOKUP" &&
        (field.config?.dataSource as string | undefined) ===
          "ACCESS_SERVICES" && (
          <p className="text-muted-foreground border-border bg-muted rounded-md border px-3 py-2 text-sm">
            Options are loaded live from the Access Services catalog. No manual
            options needed.
          </p>
        )}

      {/* SYSTEM_FIELD: systemField selector */}
      {field.type === "SYSTEM_FIELD" && (
        <label className="block">
          <span className="text-muted-foreground">System field</span>
          <select
            value={
              (field.config?.systemField as string | undefined) ??
              "REQUESTER_NAME"
            }
            onChange={(e) => patchConfig({ systemField: e.target.value })}
            className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
          >
            <option value="REQUESTER_NAME">Requester name</option>
            <option value="REQUESTER_EMAIL">Requester email</option>
            <option value="REQUESTER_MANAGER_NAME">
              Requester&apos;s manager name
            </option>
          </select>
          <p className="text-muted-foreground mt-1 text-xs">
            Read-only. Resolved from the requester&apos;s account and never
            stored in field values. If required, it must be available when
            submitting.
          </p>
        </label>
      )}

      {/* Scored Matrix: rows + columns with weights */}
      {field.type === "SCORED_MATRIX" && (
        <ScoredMatrixEditor field={field} patchConfig={patchConfig} />
      )}

      {/* Repeater: sub-fields + min/max rows */}
      {field.type === "REPEATER" && (
        <RepeaterEditor field={field} patchConfig={patchConfig} />
      )}

      {/* Computed: JSON formula textarea + helper hints */}
      {field.type === "COMPUTED" && (
        <ComputedEditor field={field} onChange={onChange} />
      )}

      {/* Request link: target form picker */}
      {field.type === "REQUEST_LINK" && (
        <RequestLinkConfigEditor
          field={field}
          patchConfig={patchConfig}
          siblingForms={siblingForms}
        />
      )}

      {/* Conditional logic — single source of truth over visibilityRules */}
      <ConditionalLogicEditor
        field={field}
        onChange={onChange}
        fieldList={fieldList}
      />

      <FieldKeyEditor
        key={field.key}
        fieldKey={field.key}
        onRename={(key) => onChange({ key })}
      />
    </div>
  );
}

/** The technical key, tucked away: renaming it updates every reference. */
export function FieldKeyEditor({
  fieldKey,
  onRename,
}: {
  fieldKey: string;
  onRename: (key: string) => void;
}) {
  const [draft, setDraft] = useState(fieldKey);
  return (
    <details className="group border-border border-t pt-3">
      <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs font-medium select-none">
        Advanced
      </summary>
      <label className="mt-2 block">
        <span className="text-muted-foreground">Field key</span>
        <div className="mt-1 flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="border-input bg-card text-foreground w-full rounded-md border px-2 py-1.5 font-mono text-sm"
          />
          <button
            type="button"
            disabled={!draft.trim() || fieldKeyFromLabel(draft) === fieldKey}
            onClick={() => {
              const clean = fieldKeyFromLabel(draft);
              setDraft(clean);
              onRename(clean);
            }}
            className="border-input hover:bg-muted rounded-md border px-2.5 text-xs font-medium disabled:opacity-40"
          >
            Rename
          </button>
        </div>
        <span className="text-muted-foreground mt-1 block">
          Used by reports, conditions and the approval path. Conditions and
          field visibility update automatically.
        </span>
      </label>
    </details>
  );
}

// ===========================================================================
// REQUEST_LINK target picker
// ===========================================================================
export function RequestLinkConfigEditor({
  field,
  patchConfig,
  siblingForms,
}: {
  field: FieldDef;
  patchConfig: (patch: Record<string, unknown>) => void;
  siblingForms: Array<{ id: string; name: string }>;
}) {
  const cfg = (field.config ?? {}) as {
    targetFormName?: string;
    targetFormId?: string;
  };
  return (
    <div className="border-border bg-muted space-y-2 rounded-md border p-3">
      <p className="text-muted-foreground">Target form</p>
      <select
        value={cfg.targetFormName ?? ""}
        onChange={(e) => {
          const name = e.target.value;
          const target = siblingForms.find((f) => f.name === name);
          patchConfig({
            targetFormName: name || undefined,
            targetFormId: target?.id,
          });
        }}
        className="border-input bg-card text-foreground w-full rounded-md border px-2 py-1.5 text-sm"
      >
        <option value="">— Select form —</option>
        {siblingForms.map((f) => (
          <option key={f.id} value={f.name}>
            {f.name}
          </option>
        ))}
      </select>
      <p className="text-muted-foreground text-[11px]">
        Picker will list non-final requests on the chosen form. Cancelling the
        chosen target also cancels this request via cascade (PRD §5.3).
      </p>
    </div>
  );
}

// ===========================================================================
// Sub-editors for the new field types
// ===========================================================================

export function ScoredMatrixEditor({
  field,
  patchConfig,
}: {
  field: FieldDef;
  patchConfig: (patch: Record<string, unknown>) => void;
}) {
  const cfg = (field.config ?? {}) as {
    rows?: MatrixRow[];
    columns?: MatrixColumn[];
  };
  const rows = cfg.rows ?? [];
  const columns = cfg.columns ?? [];

  function setRows(next: MatrixRow[]) {
    patchConfig({ rows: next });
  }
  function setCols(next: MatrixColumn[]) {
    patchConfig({ columns: next });
  }

  return (
    <div className="border-border bg-muted space-y-3 rounded-md border p-3">
      <p className="text-foreground font-semibold">Scored matrix</p>

      <div>
        <p className="text-muted-foreground text-xs">Rows (e.g., likelihood)</p>
        <ul className="mt-1.5 space-y-2">
          {rows.map((r, i) => (
            <li
              key={i}
              className="border-border bg-card/60 space-y-1.5 rounded-md border p-2"
            >
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <input
                  value={r.key}
                  onChange={(e) => {
                    const next = [...rows];
                    next[i] = { ...r, key: e.target.value };
                    setRows(next);
                  }}
                  placeholder="key"
                  className="border-input bg-card text-foreground min-w-0 w-full rounded-md border px-2 py-1 font-mono text-xs"
                />
                <input
                  value={r.label}
                  onChange={(e) => {
                    const next = [...rows];
                    next[i] = { ...r, label: e.target.value };
                    setRows(next);
                  }}
                  placeholder="Label"
                  className="border-input bg-card text-foreground min-w-0 w-full rounded-md border px-2 py-1 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={r.weight ?? ""}
                  onChange={(e) => {
                    const next = [...rows];
                    next[i] = {
                      ...r,
                      weight:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    };
                    setRows(next);
                  }}
                  placeholder="Weight"
                  className="border-input bg-card text-foreground min-w-0 flex-1 rounded-md border px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  aria-label="Remove row"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  className="border-border text-destructive hover:bg-destructive/10 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm"
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() =>
            setRows([
              ...rows,
              {
                key: `r${rows.length + 1}`,
                label: `Row ${rows.length + 1}`,
                weight: rows.length + 1,
              },
            ])
          }
          className="border-border bg-card text-foreground hover:bg-muted mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold"
        >
          + Add row
        </button>
      </div>

      <div>
        <p className="text-muted-foreground text-xs">Columns (e.g., impact)</p>
        <ul className="mt-1.5 space-y-2">
          {columns.map((c, i) => (
            <li
              key={i}
              className="border-border bg-card/60 space-y-1.5 rounded-md border p-2"
            >
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <input
                  value={c.key}
                  onChange={(e) => {
                    const next = [...columns];
                    next[i] = { ...c, key: e.target.value };
                    setCols(next);
                  }}
                  placeholder="key"
                  className="border-input bg-card text-foreground min-w-0 w-full rounded-md border px-2 py-1 font-mono text-xs"
                />
                <input
                  value={c.label}
                  onChange={(e) => {
                    const next = [...columns];
                    next[i] = { ...c, label: e.target.value };
                    setCols(next);
                  }}
                  placeholder="Label"
                  className="border-input bg-card text-foreground min-w-0 w-full rounded-md border px-2 py-1 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={c.weight ?? ""}
                  onChange={(e) => {
                    const next = [...columns];
                    next[i] = {
                      ...c,
                      weight:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    };
                    setCols(next);
                  }}
                  placeholder="Weight"
                  className="border-input bg-card text-foreground min-w-0 flex-1 rounded-md border px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  aria-label="Remove column"
                  onClick={() => setCols(columns.filter((_, j) => j !== i))}
                  className="border-border text-destructive hover:bg-destructive/10 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm"
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() =>
            setCols([
              ...columns,
              {
                key: `c${columns.length + 1}`,
                label: `Col ${columns.length + 1}`,
                weight: columns.length + 1,
              },
            ])
          }
          className="border-border bg-card text-foreground hover:bg-muted mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold"
        >
          + Add column
        </button>
      </div>

      <p className="text-muted-foreground text-xs">
        Score = row.weight × column.weight. Use a Conditional Branch step to
        route on the resulting score (e.g., {'{ field: "<key>.score" }'}).
      </p>
    </div>
  );
}

export function RepeaterEditor({
  field,
  patchConfig,
}: {
  field: FieldDef;
  patchConfig: (patch: Record<string, unknown>) => void;
}) {
  const cfg = (field.config ?? {}) as {
    subFields?: RepeaterSubField[];
    minRows?: number;
    maxRows?: number;
  };
  const subFields = cfg.subFields ?? [];

  function setSubs(next: RepeaterSubField[]) {
    patchConfig({ subFields: next });
  }

  const subTypes = ["SHORT_TEXT", "LONG_TEXT", "NUMBER", "DATE", "CHECKBOX"];

  return (
    <div className="border-border bg-muted space-y-2 rounded-md border p-3">
      <p className="text-foreground font-semibold">Repeater sub-fields</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className="text-muted-foreground text-xs">Min rows</span>
          <input
            type="number"
            value={cfg.minRows ?? 0}
            onChange={(e) =>
              patchConfig({ minRows: Number(e.target.value) || 0 })
            }
            className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1 text-sm"
          />
        </label>
        <label className="block min-w-0">
          <span className="text-muted-foreground text-xs">Max rows</span>
          <input
            type="number"
            value={cfg.maxRows ?? 50}
            onChange={(e) =>
              patchConfig({ maxRows: Number(e.target.value) || 50 })
            }
            className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-2 py-1 text-sm"
          />
        </label>
      </div>

      <ul className="space-y-2">
        {subFields.map((s, i) => (
          <li
            key={i}
            className="border-border bg-card/60 space-y-1.5 rounded-md border p-2"
          >
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <input
                value={s.key}
                onChange={(e) => {
                  const next = [...subFields];
                  next[i] = { ...s, key: e.target.value };
                  setSubs(next);
                }}
                placeholder="key"
                className="border-input bg-card text-foreground min-w-0 w-full rounded-md border px-2 py-1 font-mono text-xs"
              />
              <input
                value={s.label}
                onChange={(e) => {
                  const next = [...subFields];
                  next[i] = { ...s, label: e.target.value };
                  setSubs(next);
                }}
                placeholder="Label"
                className="border-input bg-card text-foreground min-w-0 w-full rounded-md border px-2 py-1 text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={s.type}
                onChange={(e) => {
                  const next = [...subFields];
                  next[i] = { ...s, type: e.target.value };
                  setSubs(next);
                }}
                className="border-input bg-card text-foreground min-w-0 flex-1 rounded-md border px-2 py-1 text-xs"
              >
                {subTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Remove sub-field"
                onClick={() => setSubs(subFields.filter((_, j) => j !== i))}
                className="border-border text-destructive hover:bg-destructive/10 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm"
              >
                ×
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() =>
          setSubs([
            ...subFields,
            {
              key: `f${subFields.length + 1}`,
              label: `Field ${subFields.length + 1}`,
              type: "SHORT_TEXT",
            },
          ])
        }
        className="border-border bg-card text-foreground hover:bg-muted inline-flex rounded-full border px-3 py-1 text-xs font-semibold"
      >
        + Add sub-field
      </button>
    </div>
  );
}

export function ComputedEditor({
  field,
  onChange,
}: {
  field: FieldDef;
  onChange: (patch: Partial<FieldDef>) => void;
}) {
  const formulaText = field.computedFormula
    ? JSON.stringify(field.computedFormula, null, 2)
    : "";
  return (
    <details className="border-border bg-muted rounded-md border p-3">
      <summary className="text-foreground cursor-pointer font-semibold">
        Computed formula (JSON)
      </summary>
      <p className="text-muted-foreground mt-2 text-xs">
        Expression DSL —{" "}
        {`{op: "+", left: { field: "a" }, right: { field: "b" }}`}, etc.
      </p>
      <textarea
        value={formulaText}
        onChange={(e) => {
          const text = e.target.value.trim();
          if (!text) return onChange({ computedFormula: undefined });
          try {
            const parsed = JSON.parse(text);
            onChange({ computedFormula: parsed });
          } catch {
            // Ignore parse errors while user is typing.
          }
        }}
        rows={6}
        spellCheck={false}
        className="border-input bg-card text-foreground mt-2 w-full rounded-md border px-2 py-1.5 font-mono text-xs"
        placeholder='{"op": "+", "left": {"field": "a"}, "right": {"field": "b"}}'
      />
    </details>
  );
}
