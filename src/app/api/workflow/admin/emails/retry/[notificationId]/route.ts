import { NextResponse, type NextRequest } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import type { IEmailService } from "@/core/services/email.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { prisma } from "@/infrastructure/database/prisma/client";
import {
  WORKFLOW_EMAILS,
  isWorkflowEmailKey,
} from "@/core/domain/workflow/workflow-email-catalog";
import type { ITemplateRenderer } from "@/infrastructure/services/workflow/template-renderer.service";
import {
  appBaseUrl,
  renderWorkflowEmail,
} from "@/infrastructure/services/workflow/workflow-emails";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ notificationId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE);

  const { notificationId } = await context.params;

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

  if (!row || row.channel !== "EMAIL") {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (row.emailStatus !== "FAILED") {
    return NextResponse.json(
      { error: "NOT_FAILED", message: "Only failed emails can be retried." },
      { status: 400 },
    );
  }

  const recipientEmail = row.emailTo ?? row.user.email;
  if (!recipientEmail) {
    return NextResponse.json(
      { error: "NO_RECIPIENT", message: "Recipient has no email address." },
      { status: 400 },
    );
  }

  let baseUrl: string;
  try {
    baseUrl = appBaseUrl();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "CONFIG_ERROR", message },
      { status: 500 },
    );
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
      return NextResponse.json(
        { ok: false, status: "FAILED", error: errorMessage },
        { status: 502 },
      );
    }

    await prisma.notification.update({
      where: { id: row.id },
      data: {
        emailTo: recipientEmail,
        emailStatus: "SENT",
        emailError: null,
      },
    });
    return NextResponse.json({ ok: true, status: "SENT" });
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
    return NextResponse.json(
      { ok: false, status: "FAILED", error: errorMessage },
      { status: 502 },
    );
  }
}
