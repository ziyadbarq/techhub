/**
 * Workflow Send Email Job Handler
 *
 * Delivers a workflow notification email via IEmailService with BullMQ
 * retries and records delivery status (SENT / FAILED) on the Notification row.
 */

import type { Job } from "bullmq";

import type { IEmailService, ILoggerService } from "@/core/services";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { prisma } from "@/infrastructure/database/prisma/client";

export interface WorkflowSendEmailJobData {
  notificationId: string;
  to: string;
  subject: string;
  html: string;
}

export async function handleWorkflowSendEmail(
  job: Job<WorkflowSendEmailJobData>,
): Promise<void> {
  const { notificationId, to, subject, html } = job.data;
  const container = getContainer();
  const emailService = container.get<IEmailService>(DI_TOKENS.IEmailService);
  const logger = container
    .get<ILoggerService>(DI_TOKENS.ILoggerService)
    .child({ job: "workflow-send-email", notificationId });

  try {
    const result = await emailService.sendEmail({
      to,
      subject,
      body: html,
      html: true,
    });

    if (!result.success) {
      const errorMessage = result.error || "Email transport failed";
      logger.warn("workflow email delivery failed", {
        error: errorMessage,
        attempt: job.attemptsMade + 1,
      });
      await prisma.notification.update({
        where: { id: notificationId },
        data: {
          emailTo: to,
          emailStatus: "FAILED",
          emailError: errorMessage.slice(0, 1000),
        },
      });
      throw new Error(errorMessage);
    }

    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        emailTo: to,
        emailStatus: "SENT",
        emailError: null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.notification
      .update({
        where: { id: notificationId },
        data: {
          emailTo: to,
          emailStatus: "FAILED",
          emailError: message.slice(0, 1000),
        },
      })
      .catch(() => undefined);
    throw error;
  }
}
