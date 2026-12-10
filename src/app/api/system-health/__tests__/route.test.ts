import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

const mocks = vi.hoisted(() => ({ action: vi.fn(), hasPermission: vi.fn() }));
vi.mock("@/interface-adapters/controllers/setup.controller", () => ({
  checkSystemHealthAction: mocks.action,
}));
vi.mock("@/lib/permissions/server", () => ({
  hasPermission: mocks.hasPermission,
}));

describe("system health endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.action.mockResolvedValue({
      success: true,
      data: {
        coreServicesHealthy: false,
        overall: false,
        storage: { backend: "gcs", healthy: false, message: "Bucket failed" },
      },
    });
  });

  it.each([true, false])(
    "returns unhealthy with diagnostics only when authorized: %s",
    async (authorized) => {
      mocks.hasPermission.mockResolvedValue(authorized);
      const response = await GET();
      const body = await response.json();
      expect(response.status).toBe(503);
      expect(body.status).toBe("unhealthy");
      if (authorized) {
        expect(body.data.storage.healthy).toBe(false);
      } else {
        expect(body).not.toHaveProperty("data");
      }
    },
  );
});
