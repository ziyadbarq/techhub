import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  checkCoreHealth: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/di/container", () => ({ getContainer: () => ({ get: mocks.get }) }));
vi.mock("@/core/use-cases/system-setup/check-core-health", () => ({
  checkCoreHealth: mocks.checkCoreHealth,
}));
vi.mock("@/lib/logger", () => ({
  logger: { scope: () => ({ error: mocks.error }) },
}));

describe("health endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkCoreHealth.mockResolvedValue({ coreServicesHealthy: true });
  });

  it("keeps liveness independent of dependencies", async () => {
    const response = await GET(new Request("http://localhost/api/health"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.checkCoreHealth).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "reports readiness %s without details",
    async (healthy) => {
      mocks.checkCoreHealth.mockResolvedValue({ coreServicesHealthy: healthy });
      const response = await GET(
        new Request("http://localhost/api/health?mode=ready"),
      );
      expect(response.status).toBe(healthy ? 200 : 503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ ok: healthy });
    },
  );

  it("reports unexpected check errors without exposing them", async () => {
    mocks.checkCoreHealth.mockRejectedValue(new Error("sensitive"));
    const response = await GET(
      new Request("http://localhost/api/health?mode=ready"),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false });
    expect(mocks.error).toHaveBeenCalled();
  });
});
