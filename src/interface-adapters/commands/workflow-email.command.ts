/**
 * Workflow email commands for the admin email routes: built-in email toggles
 * and re-sending of failed notification emails.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import {
  WORKFLOW_EMAILS,
  isWorkflowEmailKey,
} from "@/core/domain/workflow/workflow-email-catalog";
import type { IEmailService } from "@/core/services/email.service.interface";
import type { ITemplateRenderer } from "@/core/services/template-renderer.service.interface";
import {
  appBaseUrl,
  renderWorkflowEmail,
} from "@/lib/workflows/workflow-emails";

export type RetryWorkflowEmailResult =
  | { status: "NOT_FOUND" }
  | { status: "NOT_FAILED" }
  | { status: "NO_RECIPIENT" }
  | { status: "CONFIG_ERROR"; message: string }
  | { status: "SENT" }
  | { status: "FAILED"; error: string };

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

/** Turns a built-in workflow email on or off. */
export function setWorkflowEmailEnabled(key: string, enabled: boolean) {
  return getPrisma().workflowEmailSetting.upsert({
    where: { key },
    create: { key, enabled },
    update: { enabled },
    select: { key: true, enabled: true, updatedAt: true },
  });
}

/**
 * Re-sends a notification email whose last attempt failed, re-rendering it
 * from the current template and request data.
 */
export async function retryFailedWorkflowEmail(
  notificationId: string,
): Promise<RetryWorkflowEmailResult> {
  const prisma = getPrisma();

  const row = await prisma.notification.findUnique({
    where: { id: notificationId },
    select: {
      id: true,
      channel: true,
      emailStatus: true,
      emailTo: true,
      requestId: true,
      stepInstanceId: true,
      templateKey: true,
      subject: true,
      body: true,
      user: { select: { email: true } },
    },
  });

  if (!row || row.channel !== "EMAIL") return { status: "NOT_FOUND" };
  if (row.emailStatus !== "FAILED") return { status: "NOT_FAILED" };

  const recipientEmail = row.emailTo ?? row.user.email;
  if (!recipientEmail) return { status: "NO_RECIPIENT" };

  let baseUrl: string;
  try {
    baseUrl = appBaseUrl();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: "CONFIG_ERROR", message };
  }

  const container = getContainer();
  const emailService = container.get<IEmailService>(DI_TOKENS.IEmailService);
  const templateRenderer = container.get<ITemplateRenderer>(
    DI_TOKENS.IWorkflowTemplateRenderer,
  );

  let html: string | null = null;
  let subject = row.subject;

  const vars = row.requestId
    ? await templateRenderer.buildRequestVars(prisma, row.requestId, {
        stepInstanceId: row.stepInstanceId ?? null,
        appBaseUrl: baseUrl,
      })
    : {};

  if (row.templateKey && row.requestId) {
    const tpl = await prisma.emailTemplate.findUnique({
      where: { key: row.templateKey },
      select: { subject: true, bodyHtml: true },
    });
    if (tpl) {
      subject = templateRenderer.render(tpl.subject, vars);
      html = templateRenderer.render(tpl.bodyHtml, vars, { escapeHtml: true });
    }
  }

  if (html === null) {
    const request = (vars.request ?? {}) as {
      referenceNumber?: string;
      url?: string;
    };
    html = renderWorkflowEmail({
      title: isWorkflowEmailKey(row.templateKey)
        ? WORKFLOW_EMAILS[row.templateKey].heading
        : subject,
      message: row.body,
      details: [
        ["Reference", request.referenceNumber ?? ""],
        ["Request", String(vars.form_name ?? "")],
        ["Requested by", String(vars.requester_name ?? "")],
        ["Step", String(vars.step_label ?? "")],
        ["Waiting for", String(vars.step_assignees ?? "")],
      ],
      actions: [],
      openUrl: request.url ?? null,
    });
  }

  try {
    const result = await emailService.sendEmail({
      to: recipientEmail,
      subject,
      body: html,
      html: true,
    });

    if (!result.success) {
      const errorMessage = result.error || "Email transport failed";
      await prisma.notification.update({
        where: { id: row.id },
        data: {
          emailTo: recipientEmail,
          emailStatus: "FAILED",
          emailError: errorMessage.slice(0, 1000),
        },
      });
      return { status: "FAILED", error: errorMessage };
    }

    await prisma.notification.update({
      where: { id: row.id },
      data: {
        emailTo: recipientEmail,
        emailStatus: "SENT",
        emailError: null,
      },
    });
    return { status: "SENT" };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    await prisma.notification.update({
      where: { id: row.id },
      data: {
        emailTo: recipientEmail,
        emailStatus: "FAILED",
        emailError: errorMessage.slice(0, 1000),
      },
    });
    return { status: "FAILED", error: errorMessage };
  }
}
