import { afterEach, describe, expect, it, vi } from "vitest";

import { DI_TOKENS } from "@/di/types";
import { handleSendReservationReminders } from "../send-reservation-reminders.handler";

const mocks = vi.hoisted(() => ({
  useCase: { execute: vi.fn() },
  logger: { info: vi.fn(), error: vi.fn() },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.SendReminderNotificationsUseCase)
        return mocks.useCase;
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
  return { id: "job-1", data: {}, updateProgress: vi.fn() };
}

describe("reservation reminder job URLs", () => {
  it("passes the runtime origin to the use case", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://prod.example/");
    mocks.useCase.execute.mockResolvedValue({
      notificationsSent: 1,
      reservationIds: ["reservation-1"],
    });
    await handleSendReservationReminders(job() as never);
    expect(mocks.useCase.execute).toHaveBeenCalledWith({
      daysBeforeStart: 1,
      appBaseUrl: "https://prod.example",
    });
  });

  it("fails and logs when the runtime origin is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    await expect(
      handleSendReservationReminders(job() as never),
    ).rejects.toThrow("NEXT_PUBLIC_APP_URL is required");
    expect(mocks.useCase.execute).not.toHaveBeenCalled();
    expect(mocks.logger.error).toHaveBeenCalled();
  });
});
