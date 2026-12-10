/**
 * Workflow Engine — form field, attachment binding, and visibility-checked update helpers.
 */

import {
  checkStepFieldUpdates,
  fieldStateAt,
  InvalidStateError,
  SUBMIT_STEP_KEY,
} from "@/core/domain/workflow";
import type { FormSchema } from "@/core/domain/workflow";
import {
  fileFieldIds,
  MAX_FILES_PER_FIELD,
} from "@/core/domain/workflow/file-field";
import {
  isAccessServiceField,
  serviceSlugKey,
} from "@/core/domain/workflow/service-condition";
import type { Tx } from "@/core/repositories/workflow";
import type { IExpressionEvaluator } from "@/infrastructure/services/workflow/expression-evaluator.service";

export async function loadFormFields(
  tx: Tx,
  formVersionId: string,
): Promise<Array<{ key: string; type: string }>> {
  const version = await tx.formVersion.findUnique({
    where: { id: formVersionId },
    select: { schemaJson: true },
  });
  return (
    (version?.schemaJson as { fields?: Array<{ key: string; type: string }> })
      ?.fields ?? []
  );
}

/**
 * FILE fields hold attachment references. Each one must be a file this
 * actor uploaded for this field and that isn't on a request yet, or one
 * already on this request. New uploads are linked to the request, and the
 * stored value is rebuilt from the attachment rows ({ id, name, size }),
 * never taken from the client. Mutates `values`.
 */
export async function bindFileFields(
  tx: Tx,
  requestId: string,
  fields: ReadonlyArray<{ key: string; type: string }>,
  values: Record<string, unknown>,
  actorId: string,
): Promise<void> {
  for (const field of fields) {
    if (field.type !== "FILE" || !(field.key in values)) continue;
    const ids = [...new Set(fileFieldIds(values[field.key]))];
    if (ids.length > MAX_FILES_PER_FIELD) {
      throw new InvalidStateError(
        `Too many files in "${field.key}" (at most ${MAX_FILES_PER_FIELD}).`,
      );
    }
    if (ids.length === 0) {
      values[field.key] = [];
      continue;
    }
    const rows = await tx.requestAttachment.findMany({
      where: {
        id: { in: ids },
        fieldKey: field.key,
        OR: [{ requestId: null, uploadedById: actorId }, { requestId }],
      },
      select: {
        id: true,
        requestId: true,
        filename: true,
        byteSize: true,
      },
    });
    if (rows.length !== ids.length) {
      throw new InvalidStateError(
        "An attached file is missing or can't be used here. Upload it again.",
      );
    }
    const staged = rows.filter((row) => row.requestId === null);
    if (staged.length > 0) {
      await tx.requestAttachment.updateMany({
        where: { id: { in: staged.map((row) => row.id) }, requestId: null },
        data: { requestId },
      });
    }
    const byId = new Map(rows.map((row) => [row.id, row]));
    values[field.key] = ids.map((id) => {
      const row = byId.get(id)!;
      return { id: row.id, name: row.filename, size: row.byteSize };
    });
  }
}

/** Keeps the values of fields the submission may edit; drops the rest. */
export async function filterSubmissionEditableFields(
  tx: Tx,
  formVersionId: string,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const version = await tx.formVersion.findUnique({
    where: { id: formVersionId },
    select: { schemaJson: true },
  });
  const schema = version?.schemaJson as unknown as FormSchema | undefined;
  const byKey = new Map((schema?.fields ?? []).map((f) => [f.key, f]));
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    const field = byKey.get(key);
    if (field && fieldStateAt(schema!, SUBMIT_STEP_KEY, field) === "EDITABLE") {
      kept[key] = value;
    }
  }
  return kept;
}

export async function withServiceSlugs(
  tx: Tx,
  fields: ReadonlyArray<{
    key: string;
    type: string;
    config?: Record<string, unknown>;
  }>,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const serviceFields = fields.filter(
    (f) =>
      isAccessServiceField(f) &&
      typeof values[f.key] === "string" &&
      values[f.key],
  );
  if (serviceFields.length === 0) return values;
  const services = await tx.accessService.findMany({
    where: { id: { in: serviceFields.map((f) => values[f.key] as string) } },
    select: { id: true, slug: true },
  });
  const slugById = new Map(services.map((s) => [s.id, s.slug]));
  const out: Record<string, unknown> = { ...values };
  for (const f of serviceFields) {
    const slug = slugById.get(values[f.key] as string);
    if (slug) out[serviceSlugKey(f.key)] = slug;
  }
  return out;
}

/**
 * The field changes sent with an action: only fields editable at this
 * step may change, and approving or completing needs the step's required
 * fields filled. Throws before anything is applied.
 */
export async function checkFieldUpdates(
  tx: Tx,
  expressionEvaluator: IExpressionEvaluator,
  formVersionId: string,
  stepKey: string,
  action: string,
  updates: Record<string, unknown>,
  current: Record<string, unknown>,
): Promise<void> {
  const version = await tx.formVersion.findUnique({
    where: { id: formVersionId },
    select: { schemaJson: true },
  });
  const schema = version?.schemaJson as unknown as FormSchema | undefined;
  if (!schema?.fields) return;
  const merged = { ...current, ...updates };
  const conditionFields = await withServiceSlugs(tx, schema.fields, merged);
  const problems = checkStepFieldUpdates({
    schema,
    stepKey,
    updates,
    merged,
    action,
    isShown: (field) => {
      if (!field.visibilityRules) return true;
      try {
        return expressionEvaluator.evaluateBoolean(field.visibilityRules, {
          fields: conditionFields,
        });
      } catch {
        return true; // as the form: a rule that can't be evaluated shows it
      }
    },
  });
  if (problems.length > 0) {
    throw new InvalidStateError(problems.join(" "));
  }
}
