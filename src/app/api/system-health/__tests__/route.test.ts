import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

const mocks = vi.hoisted(() => ({ action: vi.fn(), session: vi.fn() }));
vi.mock("@/interface-adapters/controllers/setup.controller", () => ({
  checkSystemHealthAction: mocks.action,
}));
vi.mock("@/lib/auth", () => ({ getSession: mocks.session }));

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
    "returns unhealthy with diagnostics only when authenticated: %s",
    async (authenticated) => {
      mocks.session.mockResolvedValue({
        session: authenticated ? { id: "session" } : null,
      });
      const response = await GET();
      const body = await response.json();
      expect(response.status).toBe(503);
      expect(body.status).toBe("unhealthy");
      if (authenticated) {
        expect(body.data.storage.healthy).toBe(false);
      } else {
        expect(body).not.toHaveProperty("data");
      }
    },
  );
});
