import { FIELD_TYPE_META } from "./field-types";

export interface Form {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  isBuiltIn?: boolean;
  referenceNumberFormat: string;
  workflowDefinition: { id: string; name: string };
  versions: Array<{
    id: string;
    versionNumber: number;
    status: string;
    publishedAt: string | null;
  }>;
  publishedVersion: {
    id: string;
    versionNumber: number;
    schemaJson: unknown;
  } | null;
  _count?: {
    requests?: number;
    versions?: number;
  };
}

export type FieldVisibility = "VISIBLE" | "HIDDEN" | "ADMINISTRATIVE";

export interface FieldDef {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  position: number;
  config?: Record<string, unknown>;
  visibilityRules?: unknown;
  computedFormula?: unknown;
  visibility?: FieldVisibility;
}

export interface MatrixRow {
  key: string;
  label: string;
  weight?: number;
}

export interface MatrixColumn {
  key: string;
  label: string;
  weight?: number;
}

export interface RepeaterSubField {
  key: string;
  label: string;
  type: string;
}

export const FIELD_TYPES: ReadonlyArray<{ value: string; label: string }> =
  FIELD_TYPE_META.map(({ value, label }) => ({ value, label }));

export function uniqueKey(fields: FieldDef[], base: string): string {
  let n = 1;
  let candidate = base;
  while (fields.some((f) => f.key === candidate)) {
    candidate = `${base}_${++n}`;
  }
  return candidate;
}

export type FieldStateValue = "EDITABLE" | "READ_ONLY" | "HIDDEN";

export interface WorkflowOption {
  id: string;
  name: string;
  publishedVersionNumber: number | null;
}

export type Snapshot = {
  fields: FieldDef[];
  perStepFieldState: Record<string, Record<string, FieldStateValue>>;
};

export const snapshotOf = (s: Snapshot) =>
  JSON.stringify({
    fields: s.fields ?? [],
    perStepFieldState: s.perStepFieldState ?? {},
  });

/** Fields an employee actually fills in (headings and lookups-only excluded). */
export const INPUT_EXCLUDED = new Set([
  "SECTION_HEADER",
  "SYSTEM_FIELD",
  "COMPUTED",
]);

export function exampleReference(format: string): string {
  const now = new Date();
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return format
    .replace(/\{YYYY\}/g, String(now.getFullYear()))
    .replace(/\{YY\}/g, pad(now.getFullYear() % 100))
    .replace(/\{MM\}/g, pad(now.getMonth() + 1))
    .replace(/\{DD\}/g, pad(now.getDate()))
    .replace(/\{seq:0?(\d+)\}/g, (_m, width: string) => pad(1, Number(width)))
    .replace(/\{seq\}/g, "1");
}
