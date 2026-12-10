// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redis: {
    status: "connecting" as string,
    get: vi.fn(),
    setex: vi.fn(),
  },
  repo: {
    getEnabledFeatureNames: vi.fn(),
    isFeatureEnabled: vi.fn(),
  },
  loggerError: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

vi.mock("@/lib/logger", () => ({
  logger: {
    scope: () => ({ error: mocks.loggerError, info: vi.fn(), warn: vi.fn() }),
  },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({ get: () => mocks.repo }),
}));

vi.mock("@/di/types", () => ({
  DI_TOKENS: { IFeatureFlagRepository: "IFeatureFlagRepository" },
}));

vi.mock("@/lib/redis", () => ({
  getRedis: () => mocks.redis,
  isRedisReady: (client: { status: string }) => client.status === "ready",
}));

import { getEnabledFeatures, isFeatureEnabled } from "../server";

describe("feature flag cache when Redis is not ready", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redis.status = "connecting";
  });

  it("getEnabledFeatures reads the database without touching Redis or logging an error", async () => {
    mocks.repo.getEnabledFeatureNames.mockResolvedValue(new Set(["ASSETS"]));

    const features = await getEnabledFeatures();

    expect([...features]).toEqual(["ASSETS"]);
    expect(mocks.redis.get).not.toHaveBeenCalled();
    expect(mocks.loggerError).not.toHaveBeenCalled();
  });

  it("isFeatureEnabled reads the database without touching Redis", async () => {
    mocks.repo.isFeatureEnabled.mockResolvedValue(true);

    const enabled = await isFeatureEnabled("ASSETS" as never);

    expect(enabled).toBe(true);
    expect(mocks.redis.get).not.toHaveBeenCalled();
    expect(mocks.loggerError).not.toHaveBeenCalled();
  });
});
