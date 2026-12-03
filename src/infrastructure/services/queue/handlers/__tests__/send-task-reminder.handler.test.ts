import { afterEach, describe, expect, it, vi } from "vitest";

import { DI_TOKENS } from "@/di/types";
import { handleSendTaskReminder } from "../send-task-reminder.handler";

const mocks = vi.hoisted(() => ({
  taskRepository: { findById: vi.fn() },
  emailService: { sendTemplatedEmail: vi.fn() },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.ITaskRepository) return mocks.taskRepository;
      if (token === DI_TOKENS.IEmailService) return mocks.emailService;
      if (token === DI_TOKENS.ILoggerService) return mocks.logger;
      throw new Error("Unexpected dependency");
    },
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

function job() {
  return {
    id: "job-1",
    data: {
      taskId: "task-1",
      email: "user@example.test",
      taskTitle: "Task",
      dueDate: "2026-01-01",
    },
    updateProgress: vi.fn(),
  };
}

describe("task reminder URLs", () => {
  it("uses the runtime origin", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://prod.example/");
    mocks.taskRepository.findById.mockResolvedValue({ status: "PENDING" });
    mocks.emailService.sendTemplatedEmail.mockResolvedValue({ success: true });

    await handleSendTaskReminder(job() as never);
    expect(mocks.emailService.sendTemplatedEmail).toHaveBeenCalledWith(
      "user@example.test",
      "task-reminder",
      expect.objectContaining({
        taskLink: "https://prod.example/tasks/task-1",
      }),
    );
  });

  it("fails the job instead of sending without a runtime origin", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    mocks.taskRepository.findById.mockResolvedValue({ status: "PENDING" });
    await expect(handleSendTaskReminder(job() as never)).rejects.toThrow(
      "NEXT_PUBLIC_APP_URL is required",
    );
    expect(mocks.emailService.sendTemplatedEmail).not.toHaveBeenCalled();
  });
});
