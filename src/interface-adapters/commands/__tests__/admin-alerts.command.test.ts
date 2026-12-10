import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  adminAlert: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({ get: () => prisma }),
}));

import { acknowledgeAdminAlert } from "../admin-alerts.command";

const openAlert = { id: "alert-1", status: "OPEN" };

describe("acknowledgeAdminAlert", () => {
  beforeEach(() => {
    prisma.adminAlert.findUnique.mockReset();
    prisma.adminAlert.update.mockReset();
  });

  it("returns null when the alert does not exist", async () => {
    prisma.adminAlert.findUnique.mockResolvedValue(null);

    await expect(
      acknowledgeAdminAlert({ id: "missing", userId: "u1" }),
    ).resolves.toBeNull();
    expect(prisma.adminAlert.update).not.toHaveBeenCalled();
  });

  it("marks an open alert acknowledged by the user", async () => {
    prisma.adminAlert.findUnique.mockResolvedValue(openAlert);
    prisma.adminAlert.update.mockResolvedValue({
      ...openAlert,
      status: "ACKNOWLEDGED",
    });

    const result = await acknowledgeAdminAlert({
      id: "alert-1",
      userId: "u1",
    });

    expect(result).toMatchObject({ status: "ACKNOWLEDGED" });
    expect(prisma.adminAlert.update).toHaveBeenCalledWith({
      where: { id: "alert-1" },
      data: expect.objectContaining({
        status: "ACKNOWLEDGED",
        acknowledgedById: "u1",
        acknowledgedAt: expect.any(Date),
      }),
    });
  });

  it("is idempotent for an already acknowledged alert", async () => {
    const acknowledged = {
      ...openAlert,
      status: "ACKNOWLEDGED",
      acknowledgedById: "someone-else",
    };
    prisma.adminAlert.findUnique.mockResolvedValue(acknowledged);

    const result = await acknowledgeAdminAlert({
      id: "alert-1",
      userId: "u1",
    });

    expect(result).toBe(acknowledged);
    expect(prisma.adminAlert.update).not.toHaveBeenCalled();
  });
});
