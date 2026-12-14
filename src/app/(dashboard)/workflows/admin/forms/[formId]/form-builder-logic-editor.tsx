"use client";

import { useEffect, useState } from "react";
import {
  fieldKeyFromServiceSlugKey,
  isAccessServiceField,
  serviceSlugKey,
} from "@/core/domain/workflow/service-condition";
import type { FieldDef } from "./form-builder.types";

// ===========================================================================
// Conditional Logic — visual rule builder
// Stores into field.visibilityRules as: { and: [ { op: "==", left: { field: "x" }, right: { const: "v" } } ] }
// or { or: [...] } depending on combinator.
// ===========================================================================
export type LogicRule = {
  fieldKey: string;
  op: "==" | "!=" | ">" | "<" | ">=" | "<=";
  value: string;
};

export type LogicState = { combinator: "and" | "or"; rules: LogicRule[] };

export function exprToLogic(expr: unknown): LogicState | null {
  if (!expr || typeof expr !== "object") return null;
  const e = expr as Record<string, unknown>;
  const combinator: "and" | "or" =
    "and" in e ? "and" : "or" in e ? "or" : "and";
  const arr = (e.and ?? e.or) as unknown;
  if (!Array.isArray(arr)) return null;
  const rules: LogicRule[] = [];
  for (const r of arr) {
    if (!r || typeof r !== "object") continue;
    const rec = r as Record<string, unknown>;
    if (typeof rec.op !== "string") continue;
    const left = rec.left as { field?: string } | undefined;
    const right = rec.right as { const?: unknown } | undefined;
    if (!left?.field) continue;
    rules.push({
      // "service#slug" is edited as the service field itself.
      fieldKey: fieldKeyFromServiceSlugKey(left.field) ?? left.field,
      op: rec.op as LogicRule["op"],
      value:
        right?.const === undefined || right.const === null
          ? ""
          : String(right.const),
    });
  }
  return { combinator, rules };
}

export function logicToExpr(
  state: LogicState,
  serviceFieldKeys: ReadonlySet<string> = new Set(),
): unknown {
  const arr = state.rules.map((r) => ({
    op: r.op,
    // A service field is compared by the service's slug, which is the same
    // in every environment (its id is not).
    left: {
      field: serviceFieldKeys.has(r.fieldKey)
        ? serviceSlugKey(r.fieldKey)
        : r.fieldKey,
    },
    right: { const: r.value },
  }));
  return { [state.combinator]: arr };
}

export const OP_LABELS: Record<LogicRule["op"], string> = {
  "==": "equals",
  "!=": "does not equal",
  ">": "is greater than",
  "<": "is less than",
  ">=": "is at least",
  "<=": "is at most",
};

export function ConditionalLogicEditor({
  field,
  onChange,
  fieldList,
}: {
  field: FieldDef;
  onChange: (patch: Partial<FieldDef>) => void;
  fieldList: FieldDef[];
}) {
  const parsed = exprToLogic(field.visibilityRules);
  const hasUnparseableRule =
    field.visibilityRules !== undefined &&
    field.visibilityRules !== null &&
    parsed === null;

  const initial: LogicState = parsed ?? { combinator: "and", rules: [] };
  const [enabled, setEnabled] = useState(initial.rules.length > 0);
  const [state, setState] = useState<LogicState>(initial);

  const peers = fieldList.filter(
    (f) =>
      f.key !== field.key &&
      f.type !== "SECTION_HEADER" &&
      f.type !== "COMPUTED",
  );
  const serviceFieldKeys = new Set(
    peers.filter((f) => isAccessServiceField(f)).map((f) => f.key),
  );

  // Services to pick from when a rule looks at a service field.
  const [services, setServices] = useState<
    Array<{ slug: string; label: string }>
  >([]);
  const needsServices = serviceFieldKeys.size > 0;
  useEffect(() => {
    if (!needsServices) return;
    let cancelled = false;
    fetch("/api/workflow/lookups/ACCESS_SERVICES?q=&limit=1000")
      .then((r) => (r.ok ? r.json() : { results: [] }))
      .then(
        (data: {
          results?: Array<{
            label: string;
            publicMetadata?: { slug?: string };
          }>;
        }) => {
          if (cancelled) return;
          setServices(
            (data.results ?? [])
              .filter((o) => o.publicMetadata?.slug)
              .map((o) => ({ slug: o.publicMetadata!.slug!, label: o.label })),
          );
        },
      )
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [needsServices]);

  const persist = (next: LogicState | null) => {
    if (!next || next.rules.length === 0) {
      onChange({ visibilityRules: undefined });
    } else {
      onChange({
        visibilityRules: logicToExpr(next, serviceFieldKeys) as never,
      });
    }
  };

  const toggle = (on: boolean) => {
    setEnabled(on);
    if (!on) persist(null);
    else if (state.rules.length > 0) persist(state);
  };

  const updateRule = (i: number, patch: Partial<LogicRule>) => {
    const rules = state.rules.map((r, idx) =>
      idx === i ? { ...r, ...patch } : r,
    );
    const next = { ...state, rules };
    setState(next);
    persist(next);
  };

  const addRule = () => {
    const first = peers[0];
    if (!first) return;
    const next: LogicState = {
      ...state,
      rules: [
        ...state.rules,
        { fieldKey: first.key, op: "==" as const, value: "" },
      ],
    };
    setState(next);
    setEnabled(true);
    persist(next);
  };

  const removeRule = (i: number) => {
    const rules = state.rules.filter((_, idx) => idx !== i);
    const next = { ...state, rules };
    setState(next);
    persist(next);
  };

  const setCombinator = (c: "and" | "or") => {
    const next = { ...state, combinator: c };
    setState(next);
    persist(next);
  };

  // Rare: existing rule was authored by API/seed and the visual builder can't
  // round-trip it. Show a read-only warning + JSON instead of editing UI.
  if (hasUnparseableRule) {
    return (
      <div className="border-border bg-muted space-y-2 rounded-xl border p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground font-semibold">
            Conditional logic
          </span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase dark:bg-amber-400/15 dark:text-amber-300">
            Advanced
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          This field has an advanced visibility rule that can&apos;t be edited
          here. Clear it to use the visual builder, or edit through the API.
        </p>
        <pre className="border-border bg-card text-foreground overflow-x-auto rounded-md border p-2 font-mono text-[11px]">
          {JSON.stringify(field.visibilityRules, null, 2)}
        </pre>
        <button
          type="button"
          onClick={() => onChange({ visibilityRules: undefined })}
          className="text-destructive text-xs font-semibold hover:underline"
        >
          Clear advanced rule
        </button>
      </div>
    );
  }

  return (
    <div className="border-border bg-muted space-y-3 rounded-xl border p-3">
      <label className="flex cursor-pointer items-center justify-between gap-2">
        <span className="text-foreground font-semibold">Conditional logic</span>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
        />
      </label>

      {!enabled ? (
        <p className="text-muted-foreground text-xs">
          Field is always visible (subject to step state). Toggle on to make it
          appear only when conditions are met.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
            <span>Show this field when</span>
            {state.rules.length > 1 ? (
              <select
                value={state.combinator}
                onChange={(e) => setCombinator(e.target.value as "and" | "or")}
                className="border-border bg-card text-foreground rounded-md border px-2 py-0.5 text-xs font-semibold"
              >
                <option value="and">all</option>
                <option value="or">any</option>
              </select>
            ) : (
              <span className="text-foreground font-semibold">the</span>
            )}
            <span>of these rules match:</span>
          </div>

          {state.rules.length === 0 ? (
            <p className="border-border bg-card text-muted-foreground rounded-md border border-dashed px-3 py-2 text-xs">
              No rules yet — click <b>Add rule</b> below.
            </p>
          ) : null}

          {state.rules.map((r, i) => {
            const peer = peers.find((p) => p.key === r.fieldKey);
            return (
              <div
                key={i}
                className="border-border bg-card rounded-lg border p-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="bg-muted text-foreground rounded-md px-2 py-1 font-mono text-[11px]">
                    {peer?.label || r.fieldKey}
                  </span>
                  <select
                    value={r.op}
                    onChange={(e) =>
                      updateRule(i, { op: e.target.value as LogicRule["op"] })
                    }
                    className="border-border bg-card text-foreground rounded-md border px-2 py-1 text-xs"
                    aria-label="Operator"
                  >
                    {(serviceFieldKeys.has(r.fieldKey)
                      ? (["==", "!="] as LogicRule["op"][])
                      : (Object.keys(OP_LABELS) as LogicRule["op"][])
                    ).map((op) => (
                      <option key={op} value={op}>
                        {serviceFieldKeys.has(r.fieldKey)
                          ? op === "=="
                            ? "is"
                            : "is not"
                          : OP_LABELS[op]}
                      </option>
                    ))}
                  </select>
                  {serviceFieldKeys.has(r.fieldKey) ? (
                    <select
                      value={r.value}
                      onChange={(e) => updateRule(i, { value: e.target.value })}
                      aria-label="Service"
                      className="border-border bg-card text-foreground min-w-0 flex-1 rounded-md border px-2 py-1 text-xs"
                    >
                      <option value="">Choose a service…</option>
                      {services.map((svc) => (
                        <option key={svc.slug} value={svc.slug}>
                          {svc.label}
                        </option>
                      ))}
                      {r.value &&
                      !services.some((svc) => svc.slug === r.value) ? (
                        <option value={r.value}>
                          {r.value} (not in this environment)
                        </option>
                      ) : null}
                    </select>
                  ) : (
                    <input
                      value={r.value}
                      onChange={(e) => updateRule(i, { value: e.target.value })}
                      placeholder="value"
                      className="border-border bg-card text-foreground min-w-0 flex-1 rounded-md border px-2 py-1 text-xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeRule(i)}
                    className="text-muted-foreground hover:bg-destructive/15 hover:text-destructive inline-flex h-6 w-6 items-center justify-center rounded-full"
                    aria-label="Remove rule"
                  >
                    ×
                  </button>
                </div>
                <details className="mt-1.5">
                  <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-[11px]">
                    Change reference field
                  </summary>
                  <select
                    value={r.fieldKey}
                    onChange={(e) =>
                      updateRule(i, {
                        fieldKey: e.target.value,
                        op: "==",
                        value: "",
                      })
                    }
                    className="border-border bg-card text-foreground mt-1.5 w-full rounded-md border px-2 py-1 text-xs"
                  >
                    {peers.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label || p.key}
                      </option>
                    ))}
                  </select>
                </details>
              </div>
            );
          })}

          <button
            type="button"
            onClick={addRule}
            disabled={peers.length === 0}
            className="border-border text-info hover:border-info hover:bg-card disabled:border-border disabled:text-muted-foreground inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-xs font-semibold transition disabled:cursor-not-allowed"
          >
            + Add rule
          </button>

          {peers.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              Add another field to this form first to reference it here.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
