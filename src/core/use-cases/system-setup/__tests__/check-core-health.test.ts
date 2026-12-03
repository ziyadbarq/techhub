import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkCoreHealth } from "../check-core-health";

describe("core readiness", () => {
  const repository = {
    checkDatabaseConnection: vi.fn(),
    checkRedisConnection: vi.fn(),
    areMigrationsApplied: vi.fn(),
    getPendingMigrationsCount: vi.fn(),
  };
  const storage = { check: vi.fn() };

  beforeEach(() => {
    for (const name of [
      "DATABASE_URL",
      "REDIS_URL",
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
    ]) {
      vi.stubEnv(name, "configured");
    }
    repository.checkDatabaseConnection.mockResolvedValue(true);
    repository.checkRedisConnection.mockResolvedValue(true);
    repository.areMigrationsApplied.mockResolvedValue(true);
    repository.getPendingMigrationsCount.mockResolvedValue(0);
    storage.check.mockResolvedValue({
      backend: "gcs",
      healthy: true,
      message: "OK",
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("reports healthy only when all core dependencies pass", async () => {
    const result = await checkCoreHealth(repository as never, storage);
    expect(result.coreServicesHealthy).toBe(true);
  });

  it("fails readiness when checking the migration count throws", async () => {
    repository.getPendingMigrationsCount.mockRejectedValueOnce(
      new Error("migration query failed"),
    );
    const result = await checkCoreHealth(repository as never, storage);
    expect(result.migrations.applied).toBe(false);
    expect(result.coreServicesHealthy).toBe(false);
  });

  it.each([
    "database",
    "redis",
    "migrations",
    "environment",
    "storage",
  ] as const)("fails readiness when %s is unhealthy", async (failure) => {
    if (failure === "database")
      repository.checkDatabaseConnection.mockResolvedValue(false);
    if (failure === "redis")
      repository.checkRedisConnection.mockResolvedValue(false);
    if (failure === "migrations")
      repository.areMigrationsApplied.mockResolvedValue(false);
    if (failure === "environment") vi.stubEnv("DATABASE_URL", "");
    if (failure === "storage") {
      storage.check.mockResolvedValue({
        backend: "gcs",
        healthy: false,
        message: "Failed",
      });
    }
    const result = await checkCoreHealth(repository as never, storage);
    expect(result.coreServicesHealthy).toBe(false);
  });
});
