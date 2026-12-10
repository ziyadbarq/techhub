/**
 * Workflow Admin write operations.
 *
 * Persistence for the `/api/workflow/admin/**` routes. Each function does the
 * existence check and the write together; a missing row returns `null` (or
 * `false` for deletes) so the route can answer 404. Routes keep their own
 * feature and permission guards and input validation.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { Prisma, type WorkflowVersion } from "@/generated/prisma";
import type { PrismaClient } from "@/generated/prisma/server";
import type { WorkflowGraph } from "@/core/domain/workflow";
import {
  validateWorkflowForPublish,
  type LinkedFormField,
} from "@/core/use-cases/workflow/validation/publish-workflow.validator";
import { listLinkedFormLatestSchemas } from "@/interface-adapters/queries/workflow-admin.query";

/** Replaces the full member list of a form in one transaction. */
export function replaceFormMembers(input: {
  formId: string;
  actorId: string;
  rows: Array<{ userId: string; role: string }>;
}) {
  const prisma = getPrisma();
  return prisma.$transaction([
    prisma.formMember.deleteMany({ where: { formId: input.formId } }),
    prisma.formMember.createMany({
      data: input.rows.map((r) => ({
        formId: input.formId,
        userId: r.userId,
        role: r.role as Prisma.FormMemberCreateManyInput["role"],
        createdById: input.actorId,
      })),
      skipDuplicates: true,
    }),
  ]);
}

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

// --- Blackout periods -------------------------------------------------------

export function createBlackoutPeriod(data: Prisma.BlackoutPeriodCreateInput) {
  return getPrisma().blackoutPeriod.create({ data });
}

export async function deleteBlackoutPeriod(id: string): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.blackoutPeriod.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.blackoutPeriod.delete({ where: { id } });
  return true;
}

// --- Business calendars -----------------------------------------------------

export function createCalendar(data: Prisma.CalendarCreateInput) {
  return getPrisma().calendar.create({ data });
}

export async function updateCalendar(
  id: string,
  data: Prisma.CalendarUpdateInput,
) {
  const prisma = getPrisma();
  const existing = await prisma.calendar.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.calendar.update({ where: { id }, data });
}

// --- Delegations ------------------------------------------------------------

export function createDelegation(data: {
  fromUserId: string;
  toUserId: string;
  startsAt: Date;
  endsAt: Date | null;
}) {
  return getPrisma().delegation.create({
    data: { ...data, isActive: true },
    include: {
      fromUser: { select: { id: true, name: true, email: true } },
      toUser: { select: { id: true, name: true, email: true } },
    },
  });
}

/** Soft-deactivates so audit and snapshot history stays valid. */
export async function deactivateDelegation(id: string): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.delegation.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.delegation.update({ where: { id }, data: { isActive: false } });
  return true;
}

// --- Email templates --------------------------------------------------------

export function createEmailTemplate(data: Prisma.EmailTemplateCreateInput) {
  return getPrisma().emailTemplate.create({ data });
}

export async function updateEmailTemplate(
  id: string,
  data: Prisma.EmailTemplateUpdateInput,
) {
  const prisma = getPrisma();
  const existing = await prisma.emailTemplate.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.emailTemplate.update({ where: { id }, data });
}

export async function deleteEmailTemplate(id: string): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.emailTemplate.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.emailTemplate.delete({ where: { id } });
  return true;
}

// --- Hold reasons -----------------------------------------------------------

export function createHoldReason(data: Prisma.HoldReasonCreateInput) {
  return getPrisma().holdReason.create({ data });
}

export async function updateHoldReason(
  id: string,
  data: Prisma.HoldReasonUpdateInput,
) {
  const prisma = getPrisma();
  const existing = await prisma.holdReason.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.holdReason.update({ where: { id }, data });
}

/** Soft-deactivates to avoid breaking historical request data. */
export async function deactivateHoldReason(id: string) {
  const prisma = getPrisma();
  const existing = await prisma.holdReason.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.holdReason.update({ where: { id }, data: { isActive: false } });
}

// --- Maintenance windows ----------------------------------------------------

export function createMaintenanceWindow(
  data: Prisma.MaintenanceWindowCreateInput,
) {
  return getPrisma().maintenanceWindow.create({ data });
}

export async function deleteMaintenanceWindow(id: string): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.maintenanceWindow.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.maintenanceWindow.delete({ where: { id } });
  return true;
}

// --- Outcome codes ----------------------------------------------------------

export function createOutcomeCode(
  data: Prisma.OutcomeCodeUncheckedCreateInput,
) {
  return getPrisma().outcomeCode.create({ data });
}

export async function updateOutcomeCode(
  id: string,
  data: Prisma.OutcomeCodeUpdateInput,
) {
  const prisma = getPrisma();
  const existing = await prisma.outcomeCode.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.outcomeCode.update({ where: { id }, data });
}

/** Soft-deactivates; `Request.outcomeCodeId` may still reference the code. */
export async function deactivateOutcomeCode(id: string) {
  const prisma = getPrisma();
  const existing = await prisma.outcomeCode.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.outcomeCode.update({
    where: { id },
    data: { isActive: false },
  });
}

// --- Rejection policies -----------------------------------------------------

export function createRejectionPolicy(data: Prisma.RejectionPolicyCreateInput) {
  return getPrisma().rejectionPolicy.create({ data });
}

export async function updateRejectionPolicy(
  id: string,
  data: Prisma.RejectionPolicyUpdateInput,
) {
  const prisma = getPrisma();
  const existing = await prisma.rejectionPolicy.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;
  return prisma.rejectionPolicy.update({ where: { id }, data });
}

// --- Forms ------------------------------------------------------------------

/** Creates the form and its first (empty) DRAFT version. */
export async function createFormWithInitialDraft(
  data: Prisma.FormUncheckedCreateInput,
) {
  const prisma = getPrisma();
  const form = await prisma.form.create({ data });
  const draft = await prisma.formVersion.create({
    data: {
      formId: form.id,
      versionNumber: 1,
      status: "DRAFT",
      schemaJson: { fields: [] } as object,
    },
  });
  return { form, draft };
}

export function updateForm(
  formId: string,
  data: Prisma.FormUncheckedUpdateInput,
) {
  return getPrisma().form.update({ where: { id: formId }, data });
}

/** Returns the latest DRAFT, bootstrapping one from the latest version when none is open. */
export async function getOrCreateDraftVersion(formId: string) {
  const prisma = getPrisma();
  const draft = await prisma.formVersion.findFirst({
    where: { formId, status: "DRAFT" },
    orderBy: { versionNumber: "desc" },
  });
  if (draft) return draft;

  const latest = await prisma.formVersion.findFirst({
    where: { formId },
    orderBy: { versionNumber: "desc" },
  });
  const next = (latest?.versionNumber ?? 0) + 1;
  return prisma.formVersion.create({
    data: {
      formId,
      versionNumber: next,
      status: "DRAFT",
      schemaJson: (latest?.schemaJson ?? { fields: [] }) as object,
    },
  });
}

export function updateDraftSchema(
  draftId: string,
  schemaJson: Prisma.InputJsonValue,
) {
  return getPrisma().formVersion.update({
    where: { id: draftId },
    data: { schemaJson },
  });
}

/**
 * Publishes a draft in one transaction: archives the previous published
 * version, marks the draft published, and materialises its FormField rows.
 */
export function publishFormVersion(input: {
  formId: string;
  draftId: string;
  previousPublishedVersionId: string | null;
  publishedById: string;
}) {
  return getPrisma().$transaction(async (tx) => {
    // Archive the previously-published version (allowed transition)
    if (input.previousPublishedVersionId) {
      await tx.formVersion.update({
        where: { id: input.previousPublishedVersionId },
        data: { status: "ARCHIVED" },
      });
    }
    const published = await tx.formVersion.update({
      where: { id: input.draftId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedById: input.publishedById,
      },
    });
    await tx.form.update({
      where: { id: input.formId },
      data: { publishedVersionId: published.id },
    });

    // Materialize FormField rows for fast indexed reads
    const fields =
      (
        published.schemaJson as {
          fields?: Array<{
            key: string;
            label: string;
            type: string;
            required?: boolean;
            position: number;
          }>;
        }
      ).fields ?? [];
    for (const f of fields) {
      await tx.formField.upsert({
        where: {
          formVersionId_key: { formVersionId: published.id, key: f.key },
        },
        update: {
          label: f.label,
          type: f.type as never,
          required: f.required ?? false,
          position: f.position,
        },
        create: {
          formVersionId: published.id,
          key: f.key,
          label: f.label,
          type: f.type as never,
          required: f.required ?? false,
          position: f.position,
        },
      });
    }

    return published;
  });
}

// --- Workflow definitions ---------------------------------------------------

/** Creates the definition and its first (empty) DRAFT version. */
export async function createWorkflowDefinitionWithDraft(input: {
  name: string;
  description: string | null;
}) {
  const prisma = getPrisma();
  const definition = await prisma.workflowDefinition.create({
    data: { name: input.name, description: input.description },
  });
  const draft = await prisma.workflowVersion.create({
    data: {
      workflowDefinitionId: definition.id,
      versionNumber: 1,
      status: "DRAFT",
      graphJson: { start: "", steps: [] } as object,
    },
  });
  return { definition, draft };
}

export function updateWorkflowDefinition(
  workflowId: string,
  data: Prisma.WorkflowDefinitionUpdateInput,
) {
  return getPrisma().workflowDefinition.update({
    where: { id: workflowId },
    data,
  });
}

/** Returns the latest DRAFT, bootstrapping one from the latest version when none is open. */
export async function getOrCreateWorkflowDraft(workflowId: string) {
  const prisma = getPrisma();
  const draft = await prisma.workflowVersion.findFirst({
    where: { workflowDefinitionId: workflowId, status: "DRAFT" },
    orderBy: { versionNumber: "desc" },
  });
  if (draft) return draft;

  const latest = await prisma.workflowVersion.findFirst({
    where: { workflowDefinitionId: workflowId },
    orderBy: { versionNumber: "desc" },
  });
  const next = (latest?.versionNumber ?? 0) + 1;
  return prisma.workflowVersion.create({
    data: {
      workflowDefinitionId: workflowId,
      versionNumber: next,
      status: "DRAFT",
      graphJson: (latest?.graphJson ?? { start: "", steps: [] }) as object,
    },
  });
}

export function updateWorkflowDraftGraph(
  draftId: string,
  graphJson: Prisma.InputJsonValue,
) {
  return getPrisma().workflowVersion.update({
    where: { id: draftId },
    data: { graphJson },
  });
}

/**
 * Validates the draft against its linked forms and, when it passes, publishes
 * it in one transaction: archives the previous published version, marks the
 * draft published, and materialises its WorkflowStep rows.
 */
export async function publishWorkflowDraft(input: {
  workflowId: string;
  draft: { id: string; graphJson: Prisma.JsonValue };
  previousPublishedVersionId: string | null;
  publishedById: string;
}): Promise<
  { ok: true; published: WorkflowVersion } | { ok: false; errors: string[] }
> {
  const prisma = getPrisma();

  // Load fields from all linked forms (latest version) so publish validation
  // can verify ACCESS_SERVICE_ROLE, FALLBACK, and service gates.
  const linkedForms = await listLinkedFormLatestSchemas(input.workflowId);
  const linkedFormFields: LinkedFormField[] = [];
  for (const form of linkedForms) {
    const schema = form.versions[0]?.schemaJson as
      { fields?: LinkedFormField[] } | undefined;
    if (schema?.fields) {
      linkedFormFields.push(...schema.fields);
    }
  }

  const validation = validateWorkflowForPublish(
    input.draft.graphJson as unknown as WorkflowGraph,
    linkedFormFields,
  );
  if (!validation.isValid) {
    return { ok: false, errors: validation.errors };
  }

  const published = await prisma.$transaction(async (tx) => {
    if (input.previousPublishedVersionId) {
      await tx.workflowVersion.update({
        where: { id: input.previousPublishedVersionId },
        data: { status: "ARCHIVED" },
      });
    }
    const nextPublished = await tx.workflowVersion.update({
      where: { id: input.draft.id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedById: input.publishedById,
      },
    });
    await tx.workflowDefinition.update({
      where: { id: input.workflowId },
      data: { publishedVersionId: nextPublished.id },
    });
    // Materialize WorkflowStep rows
    const steps =
      (
        nextPublished.graphJson as {
          steps?: Array<{
            key: string;
            type: string;
            position: number;
            config?: object;
          }>;
        }
      ).steps ?? [];
    for (const s of steps) {
      const cfg = s.config
        ? (s.config as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull;
      await tx.workflowStep.upsert({
        where: {
          workflowVersionId_key: {
            workflowVersionId: nextPublished.id,
            key: s.key,
          },
        },
        update: { type: s.type as never, position: s.position, config: cfg },
        create: {
          workflowVersionId: nextPublished.id,
          key: s.key,
          type: s.type as never,
          position: s.position,
          config: cfg,
        },
      });
    }
    return nextPublished;
  });

  return { ok: true, published };
}

// --- Form notification bindings ---------------------------------------------

export function createFormNotificationBinding(
  data: Prisma.FormNotificationBindingUncheckedCreateInput,
) {
  return getPrisma().formNotificationBinding.create({ data });
}

export function updateFormNotificationBinding(
  id: string,
  data: Prisma.FormNotificationBindingUncheckedUpdateInput,
) {
  return getPrisma().formNotificationBinding.update({ where: { id }, data });
}

export async function deleteFormNotificationBinding(id: string) {
  await getPrisma().formNotificationBinding.delete({ where: { id } });
}

// --- Watcher subscriptions --------------------------------------------------

/** Both the form and the role must exist; returns null when either is missing. */
export async function createWatcherSubscription(input: {
  formId: string;
  roleId: string;
}) {
  const prisma = getPrisma();
  const [form, role] = await Promise.all([
    prisma.form.findUnique({
      where: { id: input.formId },
      select: { id: true },
    }),
    prisma.role.findUnique({
      where: { id: input.roleId },
      select: { id: true },
    }),
  ]);
  if (!form || !role) return null;

  return prisma.watcherSubscription.upsert({
    where: { formId_roleId: { formId: input.formId, roleId: input.roleId } },
    update: {},
    create: { formId: input.formId, roleId: input.roleId },
  });
}

export async function deleteWatcherSubscription(id: string): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.watcherSubscription.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.watcherSubscription.delete({ where: { id } });
  return true;
}
