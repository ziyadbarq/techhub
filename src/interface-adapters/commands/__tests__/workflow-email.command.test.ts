import { beforeEach, describe, expect, it, vi } from "vitest";

import { DI_TOKENS } from "@/di/types";

const { mockPrisma, mockEmailService, mockTemplateRenderer, mockAppBaseUrl } =
  vi.hoisted(() => ({
    mockPrisma: {
      workflowEmailSetting: { upsert: vi.fn() },
      notification: { findUnique: vi.fn(), update: vi.fn() },
      emailTemplate: { findUnique: vi.fn() },
    },
    mockEmailService: { sendEmail: vi.fn() },
    mockTemplateRenderer: {
      buildRequestVars: vi.fn(),
      render: vi.fn(),
    },
    mockAppBaseUrl: vi.fn(),
  }));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.PrismaClient) return mockPrisma;
      if (token === DI_TOKENS.IEmailService) return mockEmailService;
      if (token === DI_TOKENS.IWorkflowTemplateRenderer)
        return mockTemplateRenderer;
      throw new Error(`Unexpected DI token: ${String(token)}`);
    },
  }),
}));

vi.mock("@/lib/workflows/workflow-emails", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    appBaseUrl: mockAppBaseUrl,
  };
});

import {
  retryFailedWorkflowEmail,
  setWorkflowEmailEnabled,
} from "../workflow-email.command";

describe("workflow-email.command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAppBaseUrl.mockReturnValue("https://techhub.example.com");
  });

  it("setWorkflowEmailEnabled upserts the setting", async () => {
    const setting = {
      key: "request.submitted",
      enabled: false,
      updatedAt: new Date(),
    };
    mockPrisma.workflowEmailSetting.upsert.mockResolvedValue(setting);

    const res = await setWorkflowEmailEnabled("request.submitted", false);
    expect(res).toBe(setting);
    expect(mockPrisma.workflowEmailSetting.upsert).toHaveBeenCalledWith({
      where: { key: "request.submitted" },
      create: { key: "request.submitted", enabled: false },
      update: { enabled: false },
      select: { key: true, enabled: true, updatedAt: true },
    });
  });

  describe("retryFailedWorkflowEmail", () => {
    it("returns NOT_FOUND when notification is missing or not EMAIL", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue(null);
      expect(await retryFailedWorkflowEmail("n1")).toEqual({
        status: "NOT_FOUND",
      });

      mockPrisma.notification.findUnique.mockResolvedValue({
        id: "n1",
        channel: "IN_APP",
      });
      expect(await retryFailedWorkflowEmail("n1")).toEqual({
        status: "NOT_FOUND",
      });
    });

    it("returns NOT_FAILED when emailStatus is not FAILED", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: "n1",
        channel: "EMAIL",
        emailStatus: "SENT",
        emailTo: "a@barq.com",
        user: { email: "a@barq.com" },
      });

      expect(await retryFailedWorkflowEmail("n1")).toEqual({
        status: "NOT_FAILED",
      });
    });

    it("returns NO_RECIPIENT when neither emailTo nor user.email is set", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: "n1",
        channel: "EMAIL",
        emailStatus: "FAILED",
        emailTo: null,
        user: { email: null },
      });

      expect(await retryFailedWorkflowEmail("n1")).toEqual({
        status: "NO_RECIPIENT",
      });
    });

    it("sends the email and marks the notification SENT on success", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: "n1",
        channel: "EMAIL",
        emailStatus: "FAILED",
        emailTo: "user@barq.com",
        requestId: null,
        stepInstanceId: null,
        templateKey: null,
        subject: "Test subject",
        body: "Test body",
        user: { email: "user@barq.com" },
      });
      mockEmailService.sendEmail.mockResolvedValue({ success: true });

      const res = await retryFailedWorkflowEmail("n1");

      expect(res).toEqual({ status: "SENT" });
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "user@barq.com",
          subject: "Test subject",
          html: true,
        }),
      );
      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: "n1" },
        data: {
          emailTo: "user@barq.com",
          emailStatus: "SENT",
          emailError: null,
        },
      });
    });

    it("marks the notification FAILED when transport fails", async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: "n1",
        channel: "EMAIL",
        emailStatus: "FAILED",
        emailTo: "user@barq.com",
        requestId: null,
        stepInstanceId: null,
        templateKey: null,
        subject: "Test subject",
        body: "Test body",
        user: { email: "user@barq.com" },
      });
      mockEmailService.sendEmail.mockResolvedValue({
        success: false,
        error: "SMTP timeout",
      });

      const res = await retryFailedWorkflowEmail("n1");

      expect(res).toEqual({ status: "FAILED", error: "SMTP timeout" });
      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: "n1" },
        data: {
          emailTo: "user@barq.com",
          emailStatus: "FAILED",
          emailError: "SMTP timeout",
        },
      });
    });
  });
});
