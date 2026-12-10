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
    <div className="text-caption mt-3 space-y-3">
      <label className="block">
        <span className="text-stone">
          {field.type === "SECTION_HEADER"
            ? "Section title"
            : "Question / label"}
        </span>
        <input
          value={field.label}
          onChange={(e) => onChange({ label: e.target.value })}
          className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1.5"
        />
      </label>
      <label className="block">
        <span className="text-stone">Type</span>
        <select
          value={field.type}
          onChange={(e) => onChange({ type: e.target.value })}
          className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1.5"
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
        <span className="text-stone">Required</span>
      </label>

      {/* Form-level visibility (PRD §4.5 — distinct from per-step state) */}
      <div className="border-hairline-soft bg-surface-soft space-y-1.5 rounded-md border p-3">
        <p className="text-stone">Visibility</p>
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
                  ? "border-brand-yellow-deep bg-yellow-light"
                  : "border-hairline-soft bg-canvas hover:border-hairline-strong"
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
                <p className="text-body-sm-medium text-ink">{opt.label}</p>
                <p className="text-stone text-[11px]">{opt.hint}</p>
              </div>
            </label>
          );
        })}
      </div>

      {/* Data source selector for LOOKUP */}
      {field.type === "LOOKUP" && (
        <label className="block">
          <span className="text-stone">Data source</span>
          <select
            value={(field.config?.dataSource as string | undefined) ?? "static"}
            onChange={(e) => patchConfig({ dataSource: e.target.value })}
            className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1.5"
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
          <span className="text-stone">Options (one per line)</span>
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
            className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1.5"
          />
        </label>
      )}

      {/* Info text for LOOKUP[ACCESS_SERVICES] */}
      {field.type === "LOOKUP" &&
        (field.config?.dataSource as string | undefined) ===
          "ACCESS_SERVICES" && (
          <p className="text-body-sm text-stone rounded-md border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] px-3 py-2">
            Options are loaded live from the Access Services catalog. No manual
            options needed.
          </p>
        )}

      {/* SYSTEM_FIELD: systemField selector */}
      {field.type === "SYSTEM_FIELD" && (
        <label className="block">
          <span className="text-stone">System field</span>
          <select
            value={
              (field.config?.systemField as string | undefined) ??
              "REQUESTER_NAME"
            }
            onChange={(e) => patchConfig({ systemField: e.target.value })}
            className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1.5"
          >
            <option value="REQUESTER_NAME">Requester name</option>
            <option value="REQUESTER_EMAIL">Requester email</option>
            <option value="REQUESTER_MANAGER_NAME">
              Requester&apos;s manager name
            </option>
          </select>
          <p className="text-caption text-stone mt-1">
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
    <details className="group border-hairline-soft border-t pt-3">
      <summary className="text-stone hover:text-ink cursor-pointer text-xs font-medium select-none">
        Advanced
      </summary>
      <label className="mt-2 block">
        <span className="text-stone">Field key</span>
        <div className="mt-1 flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="border-hairline-strong bg-canvas text-body-sm text-ink w-full rounded-md border px-2 py-1.5 font-mono"
          />
          <button
            type="button"
            disabled={!draft.trim() || fieldKeyFromLabel(draft) === fieldKey}
            onClick={() => {
              const clean = fieldKeyFromLabel(draft);
              setDraft(clean);
              onRename(clean);
            }}
            className="border-hairline-strong hover:bg-surface rounded-md border px-2.5 text-xs font-medium disabled:opacity-40"
          >
            Rename
          </button>
        </div>
        <span className="text-stone mt-1 block">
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
    <div className="border-hairline-soft bg-surface-soft space-y-2 rounded-md border p-3">
      <p className="text-stone">Target form</p>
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
        className="border-hairline-strong bg-canvas text-body-sm text-ink w-full rounded-md border px-2 py-1.5"
      >
        <option value="">— Select form —</option>
        {siblingForms.map((f) => (
          <option key={f.id} value={f.name}>
            {f.name}
          </option>
        ))}
      </select>
      <p className="text-stone text-[11px]">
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
    <div className="border-hairline bg-surface-soft space-y-3 rounded-md border p-3">
      <p className="text-ink font-semibold">Scored matrix</p>

      <div>
        <p className="text-stone">Rows (e.g., likelihood)</p>
        <ul className="mt-1 space-y-1">
          {rows.map((r, i) => (
            <li key={i} className="flex gap-1">
              <input
                value={r.key}
                onChange={(e) => {
                  const next = [...rows];
                  next[i] = { ...r, key: e.target.value };
                  setRows(next);
                }}
                placeholder="key"
                className="border-hairline-strong bg-canvas text-body-sm text-ink flex-1 rounded-md border px-2 py-1 font-mono"
              />
              <input
                value={r.label}
                onChange={(e) => {
                  const next = [...rows];
                  next[i] = { ...r, label: e.target.value };
                  setRows(next);
                }}
                placeholder="Label"
                className="border-hairline-strong bg-canvas text-body-sm text-ink flex-1 rounded-md border px-2 py-1"
              />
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
                placeholder="w"
                className="border-hairline-strong bg-canvas text-body-sm text-ink w-14 rounded-md border px-2 py-1"
              />
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
                className="border-hairline text-coral-dark rounded-full border px-2"
              >
                ×
              </button>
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
          className="border-hairline bg-canvas text-caption-bold text-charcoal hover:bg-surface mt-2 inline-flex rounded-full border px-3 py-1"
        >
          + Add row
        </button>
      </div>

      <div>
        <p className="text-stone">Columns (e.g., impact)</p>
        <ul className="mt-1 space-y-1">
          {columns.map((c, i) => (
            <li key={i} className="flex gap-1">
              <input
                value={c.key}
                onChange={(e) => {
                  const next = [...columns];
                  next[i] = { ...c, key: e.target.value };
                  setCols(next);
                }}
                placeholder="key"
                className="border-hairline-strong bg-canvas text-body-sm text-ink flex-1 rounded-md border px-2 py-1 font-mono"
              />
              <input
                value={c.label}
                onChange={(e) => {
                  const next = [...columns];
                  next[i] = { ...c, label: e.target.value };
                  setCols(next);
                }}
                placeholder="Label"
                className="border-hairline-strong bg-canvas text-body-sm text-ink flex-1 rounded-md border px-2 py-1"
              />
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
                placeholder="w"
                className="border-hairline-strong bg-canvas text-body-sm text-ink w-14 rounded-md border px-2 py-1"
              />
              <button
                type="button"
                onClick={() => setCols(columns.filter((_, j) => j !== i))}
                className="border-hairline text-coral-dark rounded-full border px-2"
              >
                ×
              </button>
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
          className="border-hairline bg-canvas text-caption-bold text-charcoal hover:bg-surface mt-2 inline-flex rounded-full border px-3 py-1"
        >
          + Add column
        </button>
      </div>

      <p className="text-caption text-stone">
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
    <div className="border-hairline bg-surface-soft space-y-2 rounded-md border p-3">
      <p className="text-ink font-semibold">Repeater sub-fields</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-stone">Min rows</span>
          <input
            type="number"
            value={cfg.minRows ?? 0}
            onChange={(e) =>
              patchConfig({ minRows: Number(e.target.value) || 0 })
            }
            className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1"
          />
        </label>
        <label className="block">
          <span className="text-stone">Max rows</span>
          <input
            type="number"
            value={cfg.maxRows ?? 50}
            onChange={(e) =>
              patchConfig({ maxRows: Number(e.target.value) || 50 })
            }
            className="border-hairline-strong bg-canvas text-body-sm text-ink mt-1 w-full rounded-md border px-2 py-1"
          />
        </label>
      </div>

      <ul className="space-y-1">
        {subFields.map((s, i) => (
          <li key={i} className="flex gap-1">
            <input
              value={s.key}
              onChange={(e) => {
                const next = [...subFields];
                next[i] = { ...s, key: e.target.value };
                setSubs(next);
              }}
              placeholder="key"
              className="border-hairline-strong bg-canvas text-body-sm text-ink flex-1 rounded-md border px-2 py-1 font-mono"
            />
            <input
              value={s.label}
              onChange={(e) => {
                const next = [...subFields];
                next[i] = { ...s, label: e.target.value };
                setSubs(next);
              }}
              placeholder="Label"
              className="border-hairline-strong bg-canvas text-body-sm text-ink flex-1 rounded-md border px-2 py-1"
            />
            <select
              value={s.type}
              onChange={(e) => {
                const next = [...subFields];
                next[i] = { ...s, type: e.target.value };
                setSubs(next);
              }}
              className="border-hairline-strong bg-canvas text-caption text-ink rounded-md border px-2 py-1"
            >
              {subTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSubs(subFields.filter((_, j) => j !== i))}
              className="border-hairline text-coral-dark rounded-full border px-2"
            >
              ×
            </button>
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
        className="border-hairline bg-canvas text-caption-bold text-charcoal hover:bg-surface inline-flex rounded-full border px-3 py-1"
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
    <details className="border-hairline bg-surface-soft rounded-md border p-3">
      <summary className="text-ink cursor-pointer font-semibold">
        Computed formula (JSON)
      </summary>
      <p className="text-caption text-stone mt-2">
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
        className="border-hairline-strong bg-canvas text-caption text-ink mt-2 w-full rounded-md border px-2 py-1.5 font-mono"
        placeholder='{"op": "+", "left": {"field": "a"}, "right": {"field": "b"}}'
      />
    </details>
  );
}
