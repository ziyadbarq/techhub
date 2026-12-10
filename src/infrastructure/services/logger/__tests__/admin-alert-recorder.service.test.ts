import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { AdminAlertRecorderService } from "../admin-alert-recorder.service";

const upsert = vi.fn();
const db = { adminAlert: { upsert } } as unknown as ConstructorParameters<
  typeof AdminAlertRecorderService
>[0];

const expectedFingerprint = (level: string, source: string, message: string) =>
  createHash("sha256").update(`${level}|${source}|${message}`).digest("hex");

describe("AdminAlertRecorderService", () => {
  let service: AdminAlertRecorderService;

  beforeEach(() => {
    upsert.mockReset();
    upsert.mockResolvedValue({});
    service = new AdminAlertRecorderService(db);
  });

  it("upserts by a fingerprint of level, source and message", async () => {
    await service.record({
      level: "WARN",
      source: "UserSync.run",
      message: "User sync completed with partial per-user errors",
      context: { errorCount: 9 },
    });

    expect(upsert).toHaveBeenCalledTimes(1);
    const args = upsert.mock.calls[0][0];
    expect(args.where).toEqual({
      fingerprint: expectedFingerprint(
        "WARN",
        "UserSync.run",
        "User sync completed with partial per-user errors",
      ),
    });
    expect(args.create).toMatchObject({
      level: "WARN",
      source: "UserSync.run",
      context: { errorCount: 9 },
    });
  });

  it("increments the count and reopens an acknowledged alert on recurrence", async () => {
    await service.record({ level: "ERROR", source: "a.b", message: "m" });

    const { update } = upsert.mock.calls[0][0];
    expect(update).toMatchObject({
      occurrenceCount: { increment: 1 },
      status: "OPEN",
      acknowledgedAt: null,
      acknowledgedById: null,
    });
  });

  it("keeps the latest context on recurrence", async () => {
    await service.record({
      level: "WARN",
      source: "a.b",
      message: "m",
      context: { errors: [{ azureAdId: "new" }], password: "secret" },
    });

    const { update } = upsert.mock.calls[0][0];
    expect(update.context).toEqual({
      errors: [{ azureAdId: "new" }],
      password: "[REDACTED]",
    });
  });

  it("produces different fingerprints for different levels", async () => {
    await service.record({ level: "WARN", source: "a.b", message: "m" });
    await service.record({ level: "ERROR", source: "a.b", message: "m" });

    const first = upsert.mock.calls[0][0].where.fingerprint;
    const second = upsert.mock.calls[1][0].where.fingerprint;
    expect(first).not.toBe(second);
  });
});
