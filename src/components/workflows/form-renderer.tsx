"use client";

import { FileFieldInput } from "./file-field-input";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronsUpDown, LoaderCircle, Search, X } from "lucide-react";
import { evaluate, evaluateBoolean } from "@/lib/workflow/expression-client";
import type { Expression } from "@/core/domain/workflow";
import { serviceSlugKey } from "@/core/domain/workflow/service-condition";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { DatePicker } from "@/components/ui/date-picker";
import { RequestLinkPicker } from "./request-link-picker";
import { UserQuickCard, type UserQuickRef } from "./user-quick-card";

export interface RequesterIdentityIds {
  requesterUserId?: string | null;
  managerUserId?: string | null;
  managerPersonId?: string | null;
}

type FieldVisibility = "VISIBLE" | "HIDDEN" | "ADMINISTRATIVE";

interface FormFieldDef {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  position: number;
  config?: Record<string, unknown>;
  visibilityRules?: Expression;
  computedFormula?: Expression;
  visibility?: FieldVisibility;
}

interface FormSchema {
  fields: FormFieldDef[];
  perStepFieldState?: Record<
    string,
    Record<string, "EDITABLE" | "READ_ONLY" | "HIDDEN">
  >;
}

interface UserOption {
  id: string;
  name: string | null;
  email: string;
}

export type FieldStateMap = Record<string, "EDITABLE" | "READ_ONLY" | "HIDDEN">;

interface FormRendererProps {
  schema: FormSchema;
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  /** When set, overrides per-step state lookup for the given step key. */
  stepKey?: string;
  /** Override field state matrix entirely. */
  fieldStateOverride?: FieldStateMap;
  /** Org users for USER_PICKER. */
  users?: UserOption[];
  disabled?: boolean;
  /** Field keys that failed required-field validation; rendered with an error ring. */
  invalidFieldKeys?: string[];
  /** Resolved targetFormName → formId map for REQUEST_LINK fields. */
  formNameToId?: Record<string, string>;
  /**
   * Render audience.
   *  - "submit" (default): hides ADMINISTRATIVE fields (and HIDDEN ones).
   *  - "admin": shows ADMINISTRATIVE fields read-only; HIDDEN fields stay hidden.
   */
  mode?: "submit" | "admin";
  /** Values for SYSTEM_FIELD display (resolved server-side from requester identity). */
  systemFieldValues?: Record<string, string>;
  /** User/person IDs for clickable requester & line manager quick cards. */
  requesterIdentity?: RequesterIdentityIds;
  /**
   * Keys of the fields currently shown (after step state, visibility and
   * conditions). The submit page uses it so a field hidden by its
   * condition is not required.
   */
  onVisibleFieldsChange?: (keys: string[]) => void;
  /**
   * Reports whether each chosen ACCESS_SERVICES field requires line-manager
   * approval, so the submit page can block submission when missing.
   */
  onServiceManagerRequirementChange?: (
    byFieldKey: Record<string, boolean>,
  ) => void;
  /**
   * A side panel to show the requester's details and the chosen service's
   * approvers in, instead of inline (the submit page on wide screens).
   */
  panels?: { requester: HTMLElement | null; route: HTMLElement | null };
}

function resolveFieldState(
  schema: FormSchema,
  stepKey: string | undefined,
  override: FieldStateMap | undefined,
  fieldKey: string,
): "EDITABLE" | "READ_ONLY" | "HIDDEN" {
  if (override && fieldKey in override) return override[fieldKey];
  if (stepKey && schema.perStepFieldState?.[stepKey]?.[fieldKey]) {
    return schema.perStepFieldState[stepKey][fieldKey];
  }
  return "EDITABLE";
}

export function FormRenderer({
  schema,
  values,
  onChange,
  stepKey,
  fieldStateOverride,
  users = [],
  disabled = false,
  invalidFieldKeys = [],
  formNameToId = {},
  mode = "submit",
  systemFieldValues,
  requesterIdentity,
  onVisibleFieldsChange,
  onServiceManagerRequirementChange,
  panels,
}: FormRendererProps) {
  const resolvedSystemFieldValues = systemFieldValues ?? {};
  const invalidSet = new Set(invalidFieldKeys);
  const update = (key: string, value: unknown) => {
    onChange({ ...values, [key]: value });
  };

  const sortedFields = [...schema.fields].sort(
    (a, b) => a.position - b.position,
  );

  // Slug of the service chosen in each access-service field, so conditions
  // can say "Service is GCP" without depending on per-environment ids.
  const [serviceSlugs, setServiceSlugs] = useState<Record<string, string>>({});
  const [serviceManagerReq, setServiceManagerReq] = useState<
    Record<string, boolean>
  >({});
  const setServiceSlug = (fieldKey: string, slug: string | null) =>
    setServiceSlugs((prev) => {
      if ((prev[fieldKey] ?? null) === slug) return prev;
      const next = { ...prev };
      if (slug) next[fieldKey] = slug;
      else delete next[fieldKey];
      return next;
    });
  const setServiceRequiresManager = (
    fieldKey: string,
    requiresManager: boolean | null,
  ) =>
    setServiceManagerReq((prev) => {
      if ((prev[fieldKey] ?? null) === requiresManager) return prev;
      const next = { ...prev };
      if (requiresManager === null) delete next[fieldKey];
      else next[fieldKey] = requiresManager;
      return next;
    });
  useEffect(() => {
    onServiceManagerRequirementChange?.(serviceManagerReq);
  }, [serviceManagerReq, onServiceManagerRequirementChange]);
  const derived: Record<string, unknown> = {};
  for (const [fieldKey, slug] of Object.entries(serviceSlugs)) {
    if (values[fieldKey]) derived[serviceSlugKey(fieldKey)] = slug;
  }

  // Recompute COMPUTED fields whenever inputs change.
  const exprCtx = { fields: { ...values, ...derived } };
  const computedValues: Record<string, unknown> = {};
  for (const field of sortedFields) {
    if (field.type === "COMPUTED" && field.computedFormula) {
      try {
        computedValues[field.key] = evaluate(field.computedFormula, exprCtx);
      } catch {
        computedValues[field.key] = null;
      }
    }
  }

  const shown = (field: (typeof sortedFields)[number]): boolean => {
    if (
      resolveFieldState(schema, stepKey, fieldStateOverride, field.key) ===
      "HIDDEN"
    )
      return false;
    const visibility = field.visibility ?? "VISIBLE";
    if (visibility === "HIDDEN") return false;
    if (visibility === "ADMINISTRATIVE" && mode !== "admin") return false;
    if (field.visibilityRules) {
      try {
        return evaluateBoolean(field.visibilityRules, exprCtx);
      } catch {
        return true; // a rule that fails to evaluate leaves the field visible
      }
    }
    return true;
  };
  const visibleKeys = sortedFields
    .filter(shown)
    .map((f) => f.key)
    .join("|");
  useEffect(() => {
    onVisibleFieldsChange?.(visibleKeys ? visibleKeys.split("|") : []);
    // Report only when the set changes, not on every render.
  }, [visibleKeys, onVisibleFieldsChange]);

  // Fields filled from the requester's account (name, email, line
  // manager…) read as one details card, not as disabled inputs. Fields next
  // to each other share a card. Outside the submit form no values are
  // passed and the request page shows the requester itself.
  const hasSystemValues = systemFieldValues !== undefined;
  const systemGroupOf = new Map<string, FormFieldDef[]>();
  let group: FormFieldDef[] | null = null;
  for (const field of sortedFields) {
    if (!shown(field)) continue;
    if (field.type === "SYSTEM_FIELD") {
      if (!group) {
        group = [];
        systemGroupOf.set(field.key, group);
      }
      group.push(field);
    } else {
      group = null;
    }
  }

  const renderField = (field: FormFieldDef) => {
    if (field.type === "SYSTEM_FIELD" && shown(field)) {
      // With a side panel, every detail goes there in one card.
      if (panels?.requester) return null;
      const fields = systemGroupOf.get(field.key);
      if (!fields || !hasSystemValues) return null;
      return (
        <RequesterDetails
          key={field.key}
          fields={fields}
          values={resolvedSystemFieldValues}
          requesterIdentity={requesterIdentity}
        />
      );
    }
    const state = resolveFieldState(
      schema,
      stepKey,
      fieldStateOverride,
      field.key,
    );
    if (state === "HIDDEN") return null;

    // Form-level visibility — strongest filter.
    const visibility = field.visibility ?? "VISIBLE";
    if (visibility === "HIDDEN") return null;
    if (visibility === "ADMINISTRATIVE" && mode !== "admin") return null;

    // Runtime visibility rule — hidden wins over editable.
    if (field.visibilityRules) {
      try {
        if (!evaluateBoolean(field.visibilityRules, exprCtx)) return null;
      } catch {
        // If rule fails to evaluate, default to visible.
      }
    }

    const readOnly =
      state === "READ_ONLY" ||
      disabled ||
      (visibility === "ADMINISTRATIVE" && mode === "admin");
    const value =
      field.type === "COMPUTED"
        ? (computedValues[field.key] ?? null)
        : values[field.key];

    if (field.type === "SECTION_HEADER") {
      return (
        <div
          key={field.key}
          className="text-h5 mt-4 border-t border-[var(--color-hairline-soft)] pt-3 text-[var(--color-ink)]"
        >
          {field.label}
        </div>
      );
    }
    if (field.type === "CHECKBOX") {
      return (
        <div key={field.key} className="space-y-1">
          <label className="text-body-sm-medium inline-flex items-center gap-2 text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={value === true}
              disabled={readOnly}
              onChange={(e) => update(field.key, e.target.checked)}
              className="custom-checkbox"
            />
            <span>
              {field.label}
              {field.required ? (
                <span className="text-[var(--color-brand-blue)]"> *</span>
              ) : null}
            </span>
          </label>
        </div>
      );
    }

    const isInvalid = invalidSet.has(field.key);
    const isAdminOnly = visibility === "ADMINISTRATIVE";
    return (
      <div
        key={field.key}
        id={`field-${field.key}`}
        className="min-w-0 scroll-mt-24 space-y-2"
      >
        <label className="text-body-sm-medium flex flex-wrap items-center gap-2 text-[var(--color-ink)]">
          <span>
            {field.label}
            {field.required ? (
              <span className="text-[var(--color-brand-blue)]"> *</span>
            ) : null}
          </span>
          {isAdminOnly ? (
            <span className="rounded-full bg-[var(--color-yellow-light)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-yellow-dark)]">
              Admin only
            </span>
          ) : null}
        </label>
        {typeof field.config?.helpText === "string" &&
        field.config.helpText.trim() ? (
          <p className="text-caption -mt-1 whitespace-pre-line text-[var(--color-stone)]">
            {field.config.helpText.trim()}
          </p>
        ) : null}
        <div
          className={
            isInvalid
              ? "rounded-md ring-2 ring-[var(--color-brand-red-dark)] ring-offset-2 ring-offset-[var(--color-canvas)]"
              : ""
          }
        >
          <FieldInput
            field={field}
            value={value}
            readOnly={readOnly}
            users={users}
            onChange={(v) => update(field.key, v)}
            formNameToId={formNameToId}
            systemFieldValues={resolvedSystemFieldValues}
            requesterIdentity={requesterIdentity}
            onServiceSlug={(slug) => setServiceSlug(field.key, slug)}
            onServiceRequiresManager={(req) =>
              setServiceRequiresManager(field.key, req)
            }
            routeTarget={panels?.route ?? null}
          />
        </div>
        {isInvalid ? (
          <p className="text-caption text-[var(--color-coral-dark)]">
            This field is required.
          </p>
        ) : null}
      </div>
    );
  };

  // Short answers next to each other (From date / To date) share a row.
  const visible = sortedFields.filter(shown);
  const rows: FormFieldDef[][] = [];
  for (let i = 0; i < visible.length; i++) {
    const field = visible[i];
    const next = visible[i + 1];
    if (PAIRABLE.has(field.type) && next && PAIRABLE.has(next.type)) {
      rows.push([field, next]);
      i++;
    } else {
      rows.push([field]);
    }
  }
  const allSystemFields = visible.filter((f) => f.type === "SYSTEM_FIELD");

  return (
    <div className="space-y-6">
      {rows.map((row) =>
        row.length === 2 ? (
          <div key={row[0].key} className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
            {renderField(row[0])}
            {renderField(row[1])}
          </div>
        ) : (
          renderField(row[0])
        ),
      )}
      {panels?.requester && hasSystemValues && allSystemFields.length > 0
        ? createPortal(
            <RequesterDetails
              fields={allSystemFields}
              values={resolvedSystemFieldValues}
              requesterIdentity={requesterIdentity}
              stacked
            />,
            panels.requester,
          )
        : null}
    </div>
  );
}

/** Short answers that can sit side by side. */
const PAIRABLE = new Set(["DATE", "DATETIME", "NUMBER"]);

function FieldInput({
  field,
  value,
  readOnly,
  users,
  onChange,
  formNameToId,
  systemFieldValues = {},
  requesterIdentity,
  onServiceSlug,
  onServiceRequiresManager,
  routeTarget = null,
}: {
  field: FormFieldDef;
  value: unknown;
  readOnly: boolean;
  users: UserOption[];
  onChange: (value: unknown) => void;
  formNameToId: Record<string, string>;
  systemFieldValues?: Record<string, string>;
  requesterIdentity?: RequesterIdentityIds;
  onServiceSlug?: (slug: string | null) => void;
  onServiceRequiresManager?: (requiresManager: boolean | null) => void;
  /** Where to show the chosen service's approvers (a side panel). */
  routeTarget?: HTMLElement | null;
}) {
  const inputBase =
    "h-11 w-full rounded-md border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] px-4 text-body-md text-[var(--color-ink)] outline-none transition-colors placeholder:text-[var(--color-stone)] focus:border-[var(--color-brand-blue)] focus:ring-1 focus:ring-[var(--color-brand-blue)]";
  const textareaBase =
    "w-full rounded-md border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] px-4 py-3 text-body-md text-[var(--color-ink)] outline-none transition-colors placeholder:text-[var(--color-stone)] focus:border-[var(--color-brand-blue)] focus:ring-1 focus:ring-[var(--color-brand-blue)]";
  const ro = readOnly
    ? " bg-[var(--color-surface-soft)] text-[var(--color-stone)] cursor-not-allowed"
    : "";

  switch (field.type) {
    case "SHORT_TEXT":
      return (
        <input
          type="text"
          className={inputBase + ro}
          value={(value as string | undefined) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
        />
      );
    case "LONG_TEXT":
      return (
        <textarea
          className={textareaBase + ro}
          rows={4}
          value={(value as string | undefined) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
        />
      );
    case "NUMBER":
      return (
        <input
          type="number"
          className={inputBase + ro}
          value={(value as number | undefined) ?? ""}
          onChange={(e) =>
            onChange(e.target.value === "" ? null : Number(e.target.value))
          }
          disabled={readOnly}
        />
      );
    case "DATE":
      return (
        <DatePicker
          value={value as string | undefined}
          onChange={onChange}
          readOnly={readOnly}
          presets={isFutureDate(field) ? "future" : "none"}
          className="sm:max-w-sm"
        />
      );
    case "REQUEST_LINK": {
      const targetName =
        (field.config?.targetFormName as string | undefined) ?? "";
      const targetFormId =
        (field.config?.targetFormId as string | undefined) ??
        (targetName ? formNameToId[targetName] : "") ??
        "";
      if (!targetFormId) {
        return (
          <p className="text-caption rounded-md border border-[var(--color-hairline)] bg-[var(--color-surface-soft)] px-3 py-2 text-[var(--color-stone)]">
            REQUEST_LINK target form is not configured. Set
            <code className="mx-1">config.targetFormName</code> on this field.
          </p>
        );
      }
      return (
        <RequestLinkPicker
          value={value as string | undefined}
          onChange={onChange}
          targetFormId={targetFormId}
          readOnly={readOnly}
          placeholder={`Pick a ${targetName || "request"}`}
        />
      );
    }
    case "DATETIME":
      return (
        <DatePicker
          value={value as string | undefined}
          onChange={onChange}
          readOnly={readOnly}
          withTime
          presets={isFutureDate(field) ? "future" : "none"}
          className="sm:max-w-md"
        />
      );
    case "DROPDOWN": {
      const options = (field.config?.options as string[] | undefined) ?? [];
      return (
        <select
          className={
            inputBase +
            ro +
            " appearance-none bg-[length:16px_16px] bg-[right_16px_center] bg-no-repeat pr-10"
          }
          style={{ backgroundImage: "var(--select-chevron)" }}
          value={(value as string | undefined) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
        >
          <option value="">— Select —</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    }
    case "RADIO": {
      // Pick one, with every option visible — for short lists like
      // "New access / New permission / Revoke access". Each option is a
      // card the whole of which can be clicked.
      const options = (field.config?.options as string[] | undefined) ?? [];
      const current = (value as string | undefined) ?? "";
      return (
        <div
          role="radiogroup"
          aria-label={field.label}
          className="flex flex-wrap gap-2"
        >
          {options.map((o) => {
            const checked = current === o;
            return (
              <label
                key={o}
                className={`text-body-sm flex min-h-11 items-center gap-2.5 rounded-lg border px-3.5 py-2 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--color-brand-blue)] ${
                  checked
                    ? "border-[var(--color-ink)] bg-[var(--color-surface-soft)] font-medium text-[var(--color-ink)]"
                    : "border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-[var(--color-charcoal)]"
                } ${
                  readOnly
                    ? "cursor-not-allowed opacity-70"
                    : "cursor-pointer hover:border-[var(--color-charcoal)] hover:text-[var(--color-ink)]"
                }`}
              >
                <input
                  type="radio"
                  name={field.key}
                  value={o}
                  checked={checked}
                  disabled={readOnly}
                  onChange={() => onChange(o)}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    checked
                      ? "border-[var(--color-ink)]"
                      : "border-[var(--color-stone)]"
                  }`}
                >
                  {checked ? (
                    <span className="h-2 w-2 rounded-full bg-[var(--color-ink)]" />
                  ) : null}
                </span>
                {o}
              </label>
            );
          })}
        </div>
      );
    }
    case "MULTI_SELECT": {
      const options = (field.config?.options as string[] | undefined) ?? [];
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="flex flex-wrap gap-2">
          {options.map((o) => {
            const checked = arr.includes(o);
            return (
              <label
                key={o}
                className={`text-body-sm inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--color-brand-blue)] ${
                  checked
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] font-medium text-[var(--color-canvas)]"
                    : "border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-[var(--color-charcoal)] hover:border-[var(--color-charcoal)] hover:text-[var(--color-ink)]"
                } ${readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
              >
                {checked ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                ) : null}
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  disabled={readOnly}
                  onChange={() => {
                    const next = checked
                      ? arr.filter((x) => x !== o)
                      : [...arr, o];
                    onChange(next);
                  }}
                />
                {o}
              </label>
            );
          })}
        </div>
      );
    }
    case "USER_PICKER":
      return (
        <select
          className={
            inputBase +
            ro +
            " appearance-none bg-[length:16px_16px] bg-[right_16px_center] bg-no-repeat pr-10"
          }
          style={{ backgroundImage: "var(--select-chevron)" }}
          value={(value as string | undefined) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
        >
          <option value="">— Select user —</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name || u.email}
            </option>
          ))}
        </select>
      );
    case "FILE":
      return (
        <FileFieldInput
          fieldKey={field.key}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
        />
      );
    case "COMPUTED":
      return (
        <div
          className={
            inputBase +
            " flex cursor-not-allowed items-center bg-[var(--color-surface-soft)] text-[var(--color-charcoal)]"
          }
        >
          {value === null || value === undefined ? "—" : String(value)}
        </div>
      );
    case "SYSTEM_FIELD": {
      const systemKey =
        (field.config as { systemField?: string } | undefined)?.systemField ??
        "";
      const displayValue = systemFieldValues[systemKey] ?? "(not available)";
      return (
        <div
          className={
            inputBase +
            " flex cursor-not-allowed items-center bg-[var(--color-surface-soft)] text-[var(--color-charcoal)]"
          }
        >
          {displayValue}
        </div>
      );
    }
    case "LOOKUP": {
      const cfg = (field.config ?? {}) as {
        dataSource?: string;
        options?: Array<{ value: string; label: string }> | string[];
      };
      if (cfg.dataSource === "ACCESS_SERVICES") {
        return (
          <AccessServiceCombobox
            value={(value as string | undefined) ?? ""}
            onChange={onChange}
            onSlugChange={onServiceSlug}
            onRequiresManagerChange={onServiceRequiresManager}
            managerName={systemFieldValues.REQUESTER_MANAGER_NAME}
            requesterIdentity={requesterIdentity}
            routeTarget={routeTarget}
            readOnly={readOnly}
            inputBase={inputBase}
            ro={ro}
          />
        );
      }
      const raw = cfg.options ?? [];
      const opts = raw.map((o) =>
        typeof o === "string" ? { value: o, label: o } : o,
      );
      return (
        <select
          className={
            inputBase +
            ro +
            " appearance-none bg-[length:16px_16px] bg-[right_16px_center] bg-no-repeat pr-10"
          }
          style={{ backgroundImage: "var(--select-chevron)" }}
          value={(value as string | undefined) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
        >
          <option value="">— Select —</option>
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }
    case "REPEATER": {
      const cfg = (field.config ?? {}) as {
        subFields?: Array<{ key: string; label: string; type: string }>;
        minRows?: number;
        maxRows?: number;
      };
      const subFields = cfg.subFields ?? [];
      const rows = (
        Array.isArray(value) ? (value as Record<string, unknown>[]) : []
      ) as Record<string, unknown>[];
      const minRows = cfg.minRows ?? 0;
      const maxRows = cfg.maxRows ?? 50;

      function update(rows2: Record<string, unknown>[]) {
        onChange(rows2);
      }
      function addRow() {
        if (rows.length >= maxRows) return;
        update([...rows, {}]);
      }
      function removeRow(idx: number) {
        if (rows.length <= minRows) return;
        update(rows.filter((_, i) => i !== idx));
      }
      function updateCell(idx: number, key: string, v: unknown) {
        update(rows.map((r, i) => (i === idx ? { ...r, [key]: v } : r)));
      }

      return (
        <div className="space-y-2">
          {rows.length === 0 ? (
            <p className="text-caption text-[var(--color-stone)]">
              No rows yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {rows.map((row, idx) => (
                <li
                  key={idx}
                  className="rounded-md border border-[var(--color-hairline)] bg-[var(--color-surface-soft)] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-caption text-[var(--color-stone)]">
                      Row {idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={readOnly || rows.length <= minRows}
                      onClick={() => removeRow(idx)}
                      className="rounded-full border border-[var(--color-hairline)] px-2 py-0.5 text-[10px] text-[var(--color-coral-dark)] disabled:opacity-30"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    {subFields.map((sf) => (
                      <div key={sf.key} className="space-y-1">
                        <label className="text-caption text-[var(--color-charcoal)]">
                          {sf.label}
                        </label>
                        <input
                          type={sf.type === "NUMBER" ? "number" : "text"}
                          value={
                            (row[sf.key] as string | number | undefined) ?? ""
                          }
                          onChange={(e) => {
                            const val =
                              sf.type === "NUMBER"
                                ? e.target.value === ""
                                  ? null
                                  : Number(e.target.value)
                                : e.target.value;
                            updateCell(idx, sf.key, val);
                          }}
                          disabled={readOnly}
                          className={inputBase + ro}
                        />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            disabled={readOnly || rows.length >= maxRows}
            onClick={addRow}
            className="text-caption-bold inline-flex items-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-1 text-[var(--color-charcoal)] hover:bg-[var(--color-surface-soft)] disabled:opacity-50"
          >
            + Add row
          </button>
        </div>
      );
    }
    case "SCORED_MATRIX": {
      const cfg = (field.config ?? {}) as {
        rows?: Array<{ key: string; label: string; weight?: number }>;
        columns?: Array<{ key: string; label: string; weight?: number }>;
      };
      const rows = cfg.rows ?? [];
      const columns = cfg.columns ?? [];
      const sel = (
        value && typeof value === "object"
          ? (value as { row?: string; column?: string; score?: number })
          : {}
      ) as { row?: string; column?: string; score?: number };

      function pick(rowKey: string, colKey: string) {
        const row = rows.find((r) => r.key === rowKey);
        const col = columns.find((c) => c.key === colKey);
        const score = (row?.weight ?? 0) * (col?.weight ?? 0);
        onChange({ row: rowKey, column: colKey, score });
      }

      return (
        <div className="rounded-md border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-3">
          {rows.length === 0 || columns.length === 0 ? (
            <p className="text-caption text-[var(--color-stone)]">
              Configure rows and columns in the field settings.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="text-caption">
                <thead>
                  <tr>
                    <th className="px-2 py-1"></th>
                    {columns.map((c) => (
                      <th
                        key={c.key}
                        className="px-2 py-1 font-medium text-[var(--color-charcoal)]"
                      >
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td className="px-2 py-1 font-medium text-[var(--color-charcoal)]">
                        {r.label}
                      </td>
                      {columns.map((c) => {
                        const checked =
                          sel.row === r.key && sel.column === c.key;
                        return (
                          <td key={c.key} className="px-1 py-1">
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() => pick(r.key, c.key)}
                              className={
                                "h-9 min-w-[44px] rounded-md border px-3 transition-colors " +
                                (checked
                                  ? "border-[var(--color-brand-blue)] bg-[var(--color-surface-featured)] text-[var(--color-brand-blue)]"
                                  : "border-[var(--color-hairline-soft)] bg-[var(--color-canvas)] hover:bg-[var(--color-surface-soft)]")
                              }
                            >
                              {(r.weight ?? 0) * (c.weight ?? 0) || ""}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {sel.score !== undefined ? (
            <p className="text-caption mt-3 text-[var(--color-stone)]">
              Score:{" "}
              <span className="text-h5 text-[var(--color-ink)]">
                {sel.score}
              </span>
            </p>
          ) : null}
        </div>
      );
    }
    default:
      return (
        <input
          type="text"
          className={inputBase + ro}
          value={
            typeof value === "string"
              ? value
              : value == null
                ? ""
                : String(value)
          }
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
        />
      );
  }
}

interface AccessServiceOption {
  id: string;
  label: string;
  publicMetadata: {
    slug?: string;
    requireManagerApproval?: boolean;
    instructions?: string | null;
    owners?: Array<{ id: string; name: string }>;
    cybersecurity?: Array<{ id: string; name: string }>;
    implementers?: Array<{ id: string; name: string }>;
  };
}

/**
 * Who handles the chosen service, shown before submitting — the same path
 * the request will follow: the line manager when the service needs it,
 * then the owner, cybersecurity and the implementer, in order.
 */
function ServiceApprovers({
  meta,
  managerName,
  requesterIdentity,
}: {
  meta: AccessServiceOption["publicMetadata"];
  managerName?: string;
  requesterIdentity?: RequesterIdentityIds;
}) {
  const stages: Array<{
    title: string;
    people: UserQuickRef[];
    /** Shown instead of people (a skipped stage, or no one set). */
    note?: string;
    skipped?: boolean;
    warning?: boolean;
  }> = [
    meta.requireManagerApproval
      ? {
          title: "Line manager",
          people: managerName
            ? [
                {
                  id: requesterIdentity?.managerUserId,
                  personId: requesterIdentity?.managerPersonId,
                  name: managerName,
                },
              ]
            : [],
          note: managerName
            ? undefined
            : "No line manager assigned in your profile — required to submit",
          warning: !managerName,
        }
      : {
          title: "Line manager",
          people: [],
          note: "Not needed for this service",
          skipped: true,
        },
    { title: "Service owner", people: meta.owners ?? [] },
    { title: "Cybersecurity", people: meta.cybersecurity ?? [] },
    { title: "Implementation", people: meta.implementers ?? [] },
  ];
  let number = 0;
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] px-4 py-4">
      <p className="text-body-sm-medium text-[var(--color-ink)]">
        Who will handle this request
      </p>
      <p className="text-caption mt-0.5 text-[var(--color-stone)]">
        Your request goes through these steps, in order.
      </p>
      <ol className="mt-4">
        {stages.map((stage, i) => {
          if (!stage.skipped) number += 1;
          const last = i === stages.length - 1;
          return (
            <li
              key={stage.title}
              className="relative flex gap-3 pb-4 last:pb-0"
            >
              {!last ? (
                <span
                  aria-hidden
                  className="absolute top-7 bottom-0 left-[13px] w-px bg-[var(--color-hairline)]"
                />
              ) : null}
              <span
                className={`relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  stage.skipped
                    ? "border border-dashed border-[var(--color-hairline-strong)] bg-[var(--color-surface-soft)] text-[var(--color-stone)]"
                    : stage.warning
                      ? "bg-[var(--color-coral-dark)] text-white"
                      : "bg-[var(--color-ink)] text-[var(--color-canvas)]"
                }`}
              >
                {stage.skipped ? "–" : number}
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <p
                  className={`text-body-sm-medium ${
                    stage.skipped
                      ? "text-[var(--color-stone)]"
                      : "text-[var(--color-ink)]"
                  }`}
                >
                  {stage.title}
                </p>
                {stage.people.length > 1 ? (
                  <p className="text-caption text-[var(--color-stone)]">
                    Any one of them
                  </p>
                ) : null}
                {stage.people.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {stage.people.map((person, idx) => (
                      <PersonChip
                        key={`${person.id ?? person.personId ?? person.name}-${idx}`}
                        person={person}
                      />
                    ))}
                  </div>
                ) : (
                  <p
                    className={`text-caption mt-1 ${
                      stage.warning
                        ? "font-medium text-[var(--color-coral-dark)]"
                        : "text-[var(--color-stone)]"
                    }`}
                  >
                    {stage.note ??
                      "No one assigned yet — an admin will route it"}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function initialsOf(name: string): string {
  const parts = name.split(/[\s@.]+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function PersonChip({ person }: { person: UserQuickRef }) {
  const chip = (
    <span
      title={person.name}
      className="text-caption inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] py-0.5 pr-2.5 pl-0.5 text-[var(--color-ink)] transition-colors hover:border-[var(--color-hairline-strong)]"
    >
      <span
        aria-hidden
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-hairline)] text-[9px] font-semibold text-[var(--color-charcoal)]"
      >
        {initialsOf(person.name)}
      </span>
      <span className="truncate">{person.name}</span>
    </span>
  );
  if (!person.id && !person.personId) return chip;
  return (
    <UserQuickCard
      userId={person.id}
      personId={person.personId}
      name={person.name}
      className="max-w-full no-underline"
    >
      {chip}
    </UserQuickCard>
  );
}

/**
 * The requester's details, filled from their account (Active Directory):
 * who they are (name and email together) and any other details such as the
 * line manager — shown as text, since nobody types into them.
 */
function RequesterDetails({
  fields,
  values,
  requesterIdentity,
  stacked = false,
}: {
  fields: FormFieldDef[];
  values: Record<string, string>;
  requesterIdentity?: RequesterIdentityIds;
  /** One column, for a narrow side panel. */
  stacked?: boolean;
}) {
  const keyOf = (f: FormFieldDef) =>
    (f.config as { systemField?: string } | undefined)?.systemField ?? "";
  const nameField = fields.find((f) => keyOf(f) === "REQUESTER_NAME");
  const emailField = fields.find((f) => keyOf(f) === "REQUESTER_EMAIL");
  const others = fields.filter((f) => f !== nameField && f !== emailField);
  const name = nameField ? values.REQUESTER_NAME : undefined;
  const email = emailField ? values.REQUESTER_EMAIL : undefined;
  const identity = !!(nameField || emailField);

  return (
    <div className="rounded-lg border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] px-4 py-3">
      {identity ? (
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-sm font-semibold text-[var(--color-canvas)]"
          >
            {initialsOf(name || email || "?")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-caption text-[var(--color-stone)]">
              Requested by
            </p>
            <p className="text-body-sm-medium truncate text-[var(--color-ink)]">
              {name || email ? (
                <UserQuickCard
                  userId={requesterIdentity?.requesterUserId}
                  name={name || email || ""}
                />
              ) : (
                "Not found in Active Directory"
              )}
            </p>
            {name && email ? (
              <p className="text-caption truncate text-[var(--color-stone)]">
                {email}
              </p>
            ) : null}
          </div>
          {stacked ? null : (
            <span className="text-caption hidden shrink-0 text-[var(--color-stone)] sm:block">
              From your account
            </span>
          )}
        </div>
      ) : null}
      {others.length > 0 ? (
        <dl
          className={`grid gap-x-6 gap-y-2 ${stacked ? "" : "sm:grid-cols-2"} ${
            identity
              ? "mt-3 border-t border-[var(--color-hairline-soft)] pt-3"
              : ""
          }`}
        >
          {others.map((f) => {
            const systemKey = keyOf(f);
            const value = values[systemKey];
            const isManager = systemKey === "REQUESTER_MANAGER_NAME";
            return (
              <div key={f.key} className="min-w-0">
                <dt className="text-caption text-[var(--color-stone)]">
                  {f.label}
                </dt>
                <dd
                  className={`text-body-sm-medium truncate ${
                    value
                      ? "text-[var(--color-ink)]"
                      : "font-normal text-[var(--color-stone)]"
                  }`}
                >
                  {value ? (
                    isManager ? (
                      <UserQuickCard
                        userId={requesterIdentity?.managerUserId}
                        personId={requesterIdentity?.managerPersonId}
                        name={value}
                      />
                    ) : (
                      value
                    )
                  ) : (
                    "Not found in Active Directory"
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
}

/** A date that points ahead (an expiry, an end date): offer quick picks. */
function isFutureDate(field: FormFieldDef): boolean {
  return /expir|until|deadline|end[\s_-]?date|valid[\s_-]?to/i.test(
    `${field.key} ${field.label}`,
  );
}

function AccessServiceCombobox({
  value,
  onChange,
  onSlugChange,
  onRequiresManagerChange,
  managerName,
  requesterIdentity,
  routeTarget,
  readOnly,
  inputBase,
  ro,
}: {
  value: string;
  onChange: (v: unknown) => void;
  onSlugChange?: (slug: string | null) => void;
  onRequiresManagerChange?: (requiresManager: boolean | null) => void;
  /** The requester's line manager, named on the approval path. */
  managerName?: string;
  requesterIdentity?: RequesterIdentityIds;
  /** Shows the approval path there (a side panel) instead of here. */
  routeTarget?: HTMLElement | null;
  readOnly: boolean;
  inputBase: string;
  ro: string;
}) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<AccessServiceOption[]>([]);
  // Cache of resolved options by id — never cleared synchronously in effects
  const [resolved, setResolved] = useState<Record<string, AccessServiceOption>>(
    {},
  );
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const optionsCacheRef = useRef(new Map<string, AccessServiceOption[]>());

  // Derived: the currently selected option (null when value is empty or not yet resolved)
  const selected = value ? (resolved[value] ?? null) : null;

  // Tell the form which service is chosen (by slug) so conditions such as
  // "show Project when Service is GCP" update as soon as it resolves.
  const selectedSlug = selected?.publicMetadata.slug ?? null;
  const selectedRequiresManager = selected
    ? Boolean(selected.publicMetadata.requireManagerApproval)
    : null;
  useEffect(() => {
    onSlugChange?.(selectedSlug);
  }, [selectedSlug, onSlugChange]);
  useEffect(() => {
    onRequiresManagerChange?.(selectedRequiresManager);
  }, [selectedRequiresManager, onRequiresManagerChange]);

  // Resolve label for current value on mount / value change
  useEffect(() => {
    if (!value || resolved[value]) return;
    fetch(
      `/api/workflow/lookups/ACCESS_SERVICES?id=${encodeURIComponent(value)}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { results?: AccessServiceOption[] } | null) => {
        const match = data?.results?.find((o) => o.id === value);
        if (match) setResolved((prev) => ({ ...prev, [value]: match }));
      })
      .catch(() => null);
  }, [value, resolved]);

  useEffect(() => {
    // Prefetch the default list while the form renders. Search results are
    // cached by query so reopening the picker never flashes a loading state.
    if (optionsCacheRef.current.has(query)) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(
      () => {
        requestRef.current?.abort();
        const controller = new AbortController();
        requestRef.current = controller;
        setLoading(true);
        fetch(
          `/api/workflow/lookups/ACCESS_SERVICES?q=${encodeURIComponent(query)}&limit=1000`,
          { signal: controller.signal },
        )
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .then((data: { results: AccessServiceOption[] }) => {
            const results = data.results ?? [];
            optionsCacheRef.current.set(query, results);
            setOptions(results);
            // Cache resolved options so label lookups stay fast
            setResolved((prev) => {
              const next = { ...prev };
              for (const o of data.results ?? []) next[o.id] = o;
              return next;
            });
          })
          .catch((error: unknown) => {
            if (!(
              error instanceof DOMException && error.name === "AbortError"
            )) {
              setOptions([]);
            }
          })
          .finally(() => {
            if (requestRef.current === controller) setLoading(false);
          });
      },
      query ? 250 : 0,
    );
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      requestRef.current?.abort();
    };
  }, [query]);

  const instructions = selected?.publicMetadata?.instructions;

  if (readOnly) {
    return (
      <div
        className={
          inputBase +
          " flex cursor-not-allowed items-center bg-[var(--color-surface-soft)] text-[var(--color-charcoal)]"
        }
      >
        {selected?.label ?? (value || "—")}
      </div>
    );
  }

  return (
    <div>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setQuery("");
            setOptions(optionsCacheRef.current.get("") ?? options);
            setLoading(false);
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-label="Select a service"
            className={
              inputBase +
              ro +
              " flex w-full cursor-pointer items-center justify-between gap-3 text-left"
            }
          >
            <span
              className={
                selected
                  ? "truncate font-medium text-[var(--color-ink)]"
                  : "truncate text-[var(--color-stone)]"
              }
            >
              {selected ? selected.label : "Select a service"}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-[var(--color-stone)]" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="z-[70] w-[--radix-popover-trigger-width] overflow-hidden rounded-lg border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] p-0 shadow-lg"
        >
          <div className="relative border-b border-[var(--color-hairline-soft)] p-2">
            <Search className="pointer-events-none absolute top-1/2 left-5 h-4 w-4 -translate-y-1/2 text-[var(--color-stone)]" />
            <input
              autoFocus
              type="text"
              className="text-body-sm h-10 w-full rounded-md border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] pr-3 pl-9 text-[var(--color-ink)] outline-none focus:border-transparent focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
              placeholder="Search by service name…"
              value={query}
              onChange={(e) => {
                const nextQuery = e.target.value;
                const cached = optionsCacheRef.current.get(nextQuery);
                if (cached) {
                  setOptions(cached);
                  setLoading(false);
                }
                setQuery(nextQuery);
              }}
            />
          </div>
          <ul className="max-h-64 overflow-y-auto p-1">
            {loading ? (
              <li className="text-body-sm flex items-center justify-center gap-2 px-3 py-8 text-[var(--color-stone)]">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Loading services…
              </li>
            ) : options.length === 0 ? (
              <li className="text-body-sm px-3 py-8 text-center text-[var(--color-stone)]">
                {query ? "No matching services found" : "No services available"}
              </li>
            ) : (
              options.map((opt) => (
                <li key={opt.id}>
                  <button
                    type="button"
                    className="text-body-sm flex w-full cursor-pointer items-start gap-2 rounded-md px-3 py-2.5 text-left text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] focus:bg-[var(--color-surface-soft)] focus:outline-none"
                    onClick={() => {
                      setResolved((prev) => ({ ...prev, [opt.id]: opt }));
                      onChange(opt.id);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    <Check
                      className={
                        value === opt.id
                          ? "mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-blue)]"
                          : "mt-0.5 h-4 w-4 shrink-0 opacity-0"
                      }
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {opt.label}
                      </span>
                      {opt.publicMetadata.instructions ? (
                        <span className="text-caption mt-0.5 line-clamp-2 block text-[var(--color-stone)]">
                          {opt.publicMetadata.instructions}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
          {selected && (
            <div className="border-t border-[var(--color-hairline-soft)] p-2">
              <button
                type="button"
                className="text-caption flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[var(--color-coral-dark)] hover:bg-[var(--color-surface-soft)]"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                <X className="h-3.5 w-3.5" />
                Clear selection
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      {selected ? (
        routeTarget ? (
          createPortal(
            <ServiceApprovers
              meta={selected.publicMetadata}
              managerName={managerName}
              requesterIdentity={requesterIdentity}
            />,
            routeTarget,
          )
        ) : (
          <ServiceApprovers
            meta={selected.publicMetadata}
            managerName={managerName}
            requesterIdentity={requesterIdentity}
          />
        )
      ) : null}
      {instructions ? (
        <div className="mt-2 rounded-md border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] px-3 py-2">
          <p className="text-caption text-[var(--color-stone)]">
            {instructions}
          </p>
        </div>
      ) : null}
    </div>
  );
}
