import { describe, expect, it, vi } from "vitest";

import { SendReminderNotificationsUseCase } from "../send-reminder-notifications.use-case";

function setup() {
  const reservationRepository = {
    findInDateRange: vi.fn().mockResolvedValue([
      {
        id: "reservation-1",
        status: "CONFIRMED",
        reservedForPersonId: "person-1",
        assetId: "asset-1",
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-02"),
      },
    ]),
  };
  const assetRepository = {
    findById: vi.fn().mockResolvedValue({ assetTag: "A-1" }),
  };
  const personRepository = {
    findById: vi.fn().mockResolvedValue({
      fullName: "User",
      email: "user@example.test",
    }),
  };
  const emailService = {
    sendTemplatedEmail: vi.fn().mockResolvedValue({ success: true }),
  };
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const useCase = new SendReminderNotificationsUseCase(
    reservationRepository as never,
    assetRepository as never,
    personRepository as never,
    emailService as never,
    logger as never,
  );
  return { useCase, emailService };
}

describe("reservation reminder URLs", () => {
  it("uses the origin supplied by the job handler", async () => {
    const { useCase, emailService } = setup();
    await useCase.execute({
      daysBeforeStart: 1,
      appBaseUrl: "https://prod.example",
    });
    expect(emailService.sendTemplatedEmail).toHaveBeenCalledWith(
      "user@example.test",
      "reservation-reminder",
      expect.objectContaining({
        reservationLink: "https://prod.example/asset-reservations",
      }),
    );
  });
});
