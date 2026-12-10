import { inject, injectable, optional } from "inversify";

import type { NotificationChannel, Prisma } from "@/generated/prisma";
import { DI_TOKENS } from "@/di/types";
import { QUEUE_NAMES, WORKFLOW_JOBS } from "@/core/domain/jobs/job-names";
import type { ActionKind } from "@/core/domain/workflow";
import type { Tx } from "@/core/repositories/workflow";
import type { IEmailService } from "@/core/services/email.service.interface";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import { prisma as rootPrisma } from "@/infrastructure/database/prisma/client";

import { mintEmailActionToken } from "./email-action-tokens.service";
import { schedulePostCommit } from "./post-commit";

import { buildRequestVars, renderTemplate } from "./template-renderer.service";
import type { ITemplateRenderer } from "@/core/services/template-renderer.service.interface";
import {
  WORKFLOW_EMAILS,
  isWorkflowEmailKey,
} from "@/core/domain/workflow/workflow-email-catalog";
import {
  appBaseUrl,
  emailActionUrl,
  renderWorkflowEmail,
  type EmailAction,
} from "@/lib/workflows/workflow-emails";

export interface SendNotificationInput {
  userId: string;
  channel?: NotificationChannel;
  requestId?: string | null;
  stepInstanceId?: string | null;
  templateKey?: string;
  subject: string;
  body: string;
  payload?: Record<string, unknown>;
  /** When set, the engine mints a single-use token per (user, action) and
   *  appends approve/reject/etc. links to the email body. */
  actionLinks?: ActionKind[];
}

export interface SendToUsersInput extends Omit<
  SendNotificationInput,
  "userId" | "channel"
> {
  userIds: string[];
  formId?: string;
  /**
   * Send by email as well as in-app when the person has no preference.
   * Defaults to the built-in email's setting (WORKFLOW_EMAILS), else no.
   */
  emailByDefault?: boolean;
}

/**
 * Notification service interface.
 *
 * Channel-aware notification dispatch. Persists every notification as an
 * in-app row; for EMAIL channel additionally invokes the configured email
 * service. Failures in the email transport are swallowed so they never block
 * the engine — the in-app row is the durable record.
 */
export interface INotificationService {
  send(tx: Tx, input: SendNotificationInput): Promise<{ id: string }>;
  sendToUsers(tx: Tx, input: SendToUsersInput): Promise<void>;
}

@injectable()
export class NotificationService implements INotificationService {
  private readonly logger: ILoggerService;

  constructor(
    @inject(DI_TOKENS.ILoggerService) logger: ILoggerService,
    @inject(DI_TOKENS.IEmailService)
    private readonly emailService: IEmailService,
    @inject(DI_TOKENS.IWorkflowTemplateRenderer)
    private readonly templateRenderer: ITemplateRenderer,
    @optional()
    @inject(DI_TOKENS.IJobQueueService)
    private readonly jobQueue?: IJobQueueService,
  ) {
    this.logger = logger.child({ service: "WorkflowNotificationService" });
  }

  async send(tx: Tx, input: SendNotificationInput): Promise<{ id: string }> {
    const channel = input.channel ?? "IN_APP";

    let subject = input.subject;
    let body = input.body;
    let templateBodyHtml: string | null = null;
    let baseUrl: string | undefined;

    if (channel === "EMAIL" || (input.templateKey && input.requestId)) {
      try {
        baseUrl = appBaseUrl();
      } catch (error) {
        this.logger.warn("Cannot resolve notification URL", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // If an admin has authored an EmailTemplate matching this templateKey,
    // it takes precedence over the inline subject/body. Variables in the
    // form {{path.to.value}} are substituted from the request context.
    if (input.templateKey && input.requestId) {
      const tpl = await tx.emailTemplate.findUnique({
        where: { key: input.templateKey },
        select: { subject: true, bodyHtml: true, bodyText: true },
      });
      if (tpl) {
        const vars = await this.templateRenderer.buildRequestVars(
          tx,
          input.requestId,
          {
            stepInstanceId: input.stepInstanceId ?? null,
            appBaseUrl: baseUrl ?? "",
          },
        );
        subject = this.templateRenderer.render(tpl.subject, vars);
        // Prefer plain-text body; if only HTML is authored, strip tags so
        // the in-app notification doesn't show <p>…</p> markup.
        body = tpl.bodyText
          ? this.templateRenderer.render(tpl.bodyText, vars)
          : htmlToPlainText(this.templateRenderer.render(tpl.bodyHtml, vars));
        templateBodyHtml = this.templateRenderer.render(tpl.bodyHtml, vars, {
          escapeHtml: true,
        });
      }
    }

    const row = await tx.notification.create({
      data: {
        userId: input.userId,
        channel,
        requestId: input.requestId ?? null,
        stepInstanceId: input.stepInstanceId ?? null,
        templateKey: input.templateKey ?? null,
        subject,
        body,
        payloadJson:
          ((input.payload ?? null) as Prisma.InputJsonValue | null) ??
          undefined,
      },
      select: { id: true },
    });

    if (channel === "EMAIL" && baseUrl !== undefined) {
      try {
        const user = await tx.user.findUnique({
          where: { id: input.userId },
          select: { email: true, name: true },
        });
        if (!user) {
          await tx.notification.update({
            where: { id: row.id },
            data: {
              emailStatus: "FAILED",
              emailError: "User not found",
            },
          });
          return row;
        }

        // Action buttons: single-use tokens (72h). Each opens a confirmation
        // page — opening a link never decides anything. Skip minting when a
        // custom EmailTemplate overrides the built-in layout so we don't leave
        // orphaned unused tokens in the database.
        const actions: EmailAction[] = [];
        if (
          templateBodyHtml === null &&
          input.actionLinks &&
          input.actionLinks.length > 0 &&
          input.stepInstanceId
        ) {
          for (const action of input.actionLinks) {
            const { token } = await mintEmailActionToken(tx, {
              userId: input.userId,
              stepInstanceId: input.stepInstanceId,
              action,
            });
            actions.push({
              label: labelFor(action),
              url: emailActionUrl(token, baseUrl),
              tone:
                action === "APPROVE"
                  ? "approve"
                  : action === "REJECT"
                    ? "reject"
                    : "primary",
            });
          }
        }

        // An administrator's template wins; otherwise the built-in layout.
        let html = templateBodyHtml;
        if (html === null) {
          const vars = input.requestId
            ? await this.templateRenderer.buildRequestVars(
                tx,
                input.requestId,
                {
                  stepInstanceId: input.stepInstanceId ?? null,
                  appBaseUrl: baseUrl,
                },
              )
            : {};
          const request = (vars.request ?? {}) as {
            referenceNumber?: string;
            url?: string;
          };
          html = renderWorkflowEmail({
            title: isWorkflowEmailKey(input.templateKey)
              ? WORKFLOW_EMAILS[input.templateKey].heading
              : subject,
            message: body,
            details: [
              ["Reference", request.referenceNumber ?? ""],
              ["Request", String(vars.form_name ?? "")],
              ["Requested by", String(vars.requester_name ?? "")],
              ["Step", String(vars.step_label ?? "")],
              ["Waiting for", String(vars.step_assignees ?? "")],
            ],
            actions,
            openUrl: request.url ?? null,
          });
        }

        const recipientEmail = user.email;
        const emailSubject = subject;
        const emailHtml = html;
        const notificationId = row.id;

        // Defer outbound email HTTP I/O until after the DB transaction commits
        // so slow/failing mail transport never holds DB locks or triggers
        // interactive transaction timeouts. Prefer the BullMQ workflow queue
        // when available; fall back to direct send if Redis enqueue fails.
        await schedulePostCommit(async (deferred) => {
          const client = deferred ? rootPrisma : tx;
          if (this.jobQueue) {
            try {
              await this.jobQueue.addJob(
                QUEUE_NAMES.EMAIL,
                WORKFLOW_JOBS.SEND_EMAIL,
                {
                  notificationId,
                  to: recipientEmail,
                  subject: emailSubject,
                  html: emailHtml,
                },
                {
                  attempts: 3,
                  backoff: { type: "exponential", delay: 5000 },
                },
              );
              return;
            } catch (queueError) {
              this.logger.warn(
                "failed to enqueue workflow email, falling back to direct send",
                {
                  error:
                    queueError instanceof Error
                      ? queueError.message
                      : String(queueError),
                },
              );
            }
          }
          try {
            const result = await this.emailService.sendEmail({
              to: recipientEmail,
              subject: emailSubject,
              body: emailHtml,
              html: true,
            });
            if (!result.success) {
              const message = result.error || "Email transport failed";
              this.logger.warn("email transport returned failure", {
                error: message,
              });
              await client.notification.update({
                where: { id: notificationId },
                data: {
                  emailTo: recipientEmail,
                  emailStatus: "FAILED",
                  emailError: message.slice(0, 1000),
                },
              });
              return;
            }
            await client.notification.update({
              where: { id: notificationId },
              data: {
                emailTo: recipientEmail,
                emailStatus: "SENT",
                emailError: null,
              },
            });
          } catch (error) {
            const message =
              error instanceof Error ? error.message : String(error);
            this.logger.warn("email transport failed", { error: message });
            try {
              await client.notification.update({
                where: { id: notificationId },
                data: {
                  emailTo: recipientEmail,
                  emailStatus: "FAILED",
                  emailError: message.slice(0, 1000),
                },
              });
            } catch (updateError) {
              this.logger.warn("failed to record email delivery status", {
                error:
                  updateError instanceof Error
                    ? updateError.message
                    : String(updateError),
              });
            }
          }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn("email preparation failed", { error: message });
        try {
          const user = await tx.user.findUnique({
            where: { id: input.userId },
            select: { email: true },
          });
          await tx.notification.update({
            where: { id: row.id },
            data: {
              emailTo: user?.email ?? null,
              emailStatus: "FAILED",
              emailError: message.slice(0, 1000),
            },
          });
        } catch (updateError) {
          this.logger.warn("failed to record email delivery status", {
            error:
              updateError instanceof Error
                ? updateError.message
                : String(updateError),
          });
        }
      }
    } else if (channel === "EMAIL" && baseUrl === undefined) {
      try {
        const user = await tx.user.findUnique({
          where: { id: input.userId },
          select: { email: true },
        });
        await tx.notification.update({
          where: { id: row.id },
          data: {
            emailTo: user?.email ?? null,
            emailStatus: "FAILED",
            emailError: "Cannot resolve notification URL",
          },
        });
      } catch {
        // Best-effort; the warn above already recorded the root cause.
      }
    }
    return row;
  }

  async sendToUsers(tx: Tx, input: SendToUsersInput): Promise<void> {
    if (input.userIds.length === 0) return;

    const prefs = input.formId
      ? await tx.watcherChannelPreference.findMany({
          where: { formId: input.formId, userId: { in: input.userIds } },
          select: { userId: true, channel: true },
        })
      : [];
    const prefMap = new Map(prefs.map((p) => [p.userId, p.channel]));

    // Admin on/off for built-in emails. Missing row = on. Form-rule keys
    // (not in WORKFLOW_EMAILS) stay on.
    const emailSwitchOn = await this.isWorkflowEmailEnabled(
      tx,
      input.templateKey,
    );

    for (const userId of input.userIds) {
      const pref = prefMap.get(userId);
      if (pref === "MUTED") continue;

      const emailByDefault =
        input.emailByDefault ??
        (isWorkflowEmailKey(input.templateKey)
          ? WORKFLOW_EMAILS[input.templateKey].emailByDefault
          : false);
      let channels: NotificationChannel[] =
        pref === "BOTH"
          ? ["IN_APP", "EMAIL"]
          : pref === "EMAIL"
            ? ["EMAIL"]
            : pref === "IN_APP"
              ? ["IN_APP"]
              : emailByDefault
                ? ["IN_APP", "EMAIL"]
                : ["IN_APP"];

      if (!emailSwitchOn) {
        channels = channels.filter((ch) => ch !== "EMAIL");
        // Preference was email-only and the admin switch is off: still keep
        // the in-app row so the person sees something in TechHub.
        if (channels.length === 0) channels = ["IN_APP"];
      }

      for (const ch of channels) {
        await this.send(tx, { ...input, userId, channel: ch });
      }
    }
  }

  private async isWorkflowEmailEnabled(
    tx: Tx,
    templateKey: string | undefined,
  ): Promise<boolean> {
    if (!templateKey || !isWorkflowEmailKey(templateKey)) return true;
    const row = await tx.workflowEmailSetting.findUnique({
      where: { key: templateKey },
      select: { enabled: true },
    });
    return row?.enabled ?? true;
  }
}

function labelFor(action: ActionKind): string {
  switch (action) {
    case "APPROVE":
      return "Approve";
    case "REJECT":
      return "Reject";
    case "COMPLETE":
      return "Mark complete";
    case "ACKNOWLEDGE":
      return "Acknowledge";
    case "REQUEST_INFO":
      return "Request more info";
    case "PROVIDE_INFO":
      return "Provide info";
  }
}

/**
 * Best-effort HTML → plain text. Replaces block-level tags with newlines,
 * decodes the most common entities, and collapses whitespace. Used when an
 * EmailTemplate has only `bodyHtml` so the in-app notification shows clean
 * text instead of raw markup.
 */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Re-export module-level template helpers for compatibility with code that
// imports them directly (e.g. tests or other ported services).
export { buildRequestVars, renderTemplate };
