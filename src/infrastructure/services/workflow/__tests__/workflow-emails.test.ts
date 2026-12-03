import { afterEach, describe, expect, it, vi } from "vitest";

import { NotificationService } from "../notification.service";
import {
  appBaseUrl,
  renderWorkflowEmail,
  WORKFLOW_EMAILS,
  workflowEmailSamples,
} from "../workflow-emails";

const ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ENV };
});

describe("renderWorkflowEmail", () => {
  it("escapes what it shows and leaves out empty details", () => {
    const html = renderWorkflowEmail({
      title: "Waiting <for> you",
      message: "Line one\nLine <two>",
      details: [
        ["Reference", "AM-1"],
        ["Step", ""],
      ],
      actions: [
        { label: "Approve", url: "https://x/a?b=1&c=2", tone: "approve" },
      ],
      openUrl: "https://x/r/1",
    });
    expect(html).toContain("Waiting &lt;for&gt; you");
    expect(html).toContain("Line one<br>Line &lt;two&gt;");
    expect(html).toContain("AM-1");
    expect(html).not.toContain(">Step<");
    expect(html).toContain('href="https://x/a?b=1&amp;c=2"');
    expect(html).toContain("Open request in TechHub");
  });

  it("has a sample for every built-in email", () => {
    const samples = workflowEmailSamples("https://techhub.test");
    expect(samples.map((s) => s.key).sort()).toEqual(
      Object.keys(WORKFLOW_EMAILS).sort(),
    );
    expect(samples[0].html).toContain(
      "https://techhub.test/workflows/requests/",
    );
  });
});

describe("appBaseUrl", () => {
  it("uses the app's public URL", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://techhub.prod.example/";
    expect(appBaseUrl()).toBe("https://techhub.prod.example");
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.BETTER_AUTH_URL = "https://auth.example";
    expect(() => appBaseUrl()).toThrow("NEXT_PUBLIC_APP_URL is required");
  });
});

describe("NotificationService.sendToUsers channels", () => {
  function setup(pref: string | null) {
    const sendEmail = vi.fn(async (_message: unknown) => ({ success: true }));
    const tx = {
      watcherChannelPreference: {
        findMany: vi.fn(async () =>
          pref ? [{ userId: "u1", channel: pref }] : [],
        ),
      },
      emailTemplate: { findUnique: vi.fn(async () => null) },
      notification: { create: vi.fn(async () => ({ id: "n1" })) },
      user: {
        findUnique: vi.fn(async () => ({ email: "u1@barq.test", name: "U" })),
      },
      emailActionToken: { create: vi.fn(async () => ({})) },
    };
    const renderer = {
      render: (s: string) => s,
      buildRequestVars: vi.fn(
        async (_tx: unknown, _id: string, options: { appBaseUrl: string }) => ({
          form_name: "Access Management",
          requester_name: "Ahmed Ali",
          step_label: "Service owner approval",
          step_assignees: "Sara Omar",
          request: {
            referenceNumber: "AM-1",
            url: `${options.appBaseUrl}/workflows/requests/r1`,
          },
        }),
      ),
    };
    const logger = { child: () => logger, warn: vi.fn() };
    const service = new NotificationService(
      logger as never,
      { sendEmail } as never,
      renderer as never,
    );
    return { service, tx, sendEmail, logger };
  }

  const input = {
    userIds: ["u1"],
    formId: "f1",
    requestId: "r1",
    stepInstanceId: "s1",
    subject: "Action needed on AM-1",
    body: "“Service owner approval” is waiting for your decision.",
    templateKey: "step.action_needed",
    actionLinks: ["APPROVE", "REJECT"] as never,
  };

  it("emails the assignee by default, with confirm links, in the layout", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://techhub.test";
    const { service, tx, sendEmail } = setup(null);
    await service.sendToUsers(tx as never, input);

    expect(tx.notification.create).toHaveBeenCalledTimes(2); // in-app + email
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const sent = sendEmail.mock.calls[0][0] as unknown as {
      body: string;
      html: boolean;
    };
    expect(sent.html).toBe(true);
    expect(sent.body).toContain("A request is waiting for you");
    expect(sent.body).toContain("Service owner approval");
    expect(sent.body).toContain(
      "https://techhub.test/api/workflow/email-tokens/",
    );
    expect(sent.body).toContain("https://techhub.test/workflows/requests/r1");
    expect(sent.body).toContain(">Approve<");
    expect(sent.body).toContain(">Reject<");
  });

  it("does not send an email with a missing runtime URL and logs the error", async () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    const { service, tx, sendEmail, logger } = setup(null);
    await service.sendToUsers(tx as never, input);

    expect(tx.notification.create).toHaveBeenCalledTimes(2);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(tx.emailActionToken.create).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      "Cannot resolve notification URL",
      expect.objectContaining({ error: expect.stringContaining("required") }),
    );
  });

  it("respects a person who chose in-app only", async () => {
    const { service, tx, sendEmail } = setup("IN_APP");
    await service.sendToUsers(tx as never, input);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("keeps in-app-only events off email", async () => {
    const { service, tx, sendEmail } = setup(null);
    await service.sendToUsers(tx as never, {
      ...input,
      templateKey: "request.hold",
      actionLinks: undefined,
    });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
