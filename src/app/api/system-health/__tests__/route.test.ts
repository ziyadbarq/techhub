import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

const mocks = vi.hoisted(() => ({
  action: vi.fn(),
  statusAction: vi.fn(),
  hasPermission: vi.fn(),
}));
vi.mock("@/interface-adapters/controllers/setup.controller", () => ({
  checkSystemHealthAction: mocks.action,
  checkSystemHealthStatusAction: mocks.statusAction,
}));
vi.mock("@/lib/permissions/server", () => ({
  hasPermission: mocks.hasPermission,
}));

const unhealthyDetails = {
  coreServicesHealthy: false,
  overall: false,
  storage: { backend: "gcs", healthy: false, message: "Bucket failed" },
};

describe("system health endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.action.mockResolvedValue({ success: true, data: unhealthyDetails });
    mocks.statusAction.mockResolvedValue({
      success: true,
      data: { coreServicesHealthy: false, overall: false },
    });
  });

  it("returns full diagnostics for users with USERS_MANAGE", async () => {
    mocks.hasPermission.mockResolvedValue(true);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.status).toBe("unhealthy");
    expect(body.data.storage.healthy).toBe(false);
    expect(mocks.action).toHaveBeenCalledTimes(1);
    expect(mocks.statusAction).not.toHaveBeenCalled();
  });

  it("returns only the overall status for anonymous callers", async () => {
    mocks.hasPermission.mockResolvedValue(false);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({ success: true, status: "unhealthy" });
    expect(body).not.toHaveProperty("data");
    expect(mocks.statusAction).toHaveBeenCalledTimes(1);
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it("reports degraded with HTTP 200 when only the overall check fails", async () => {
    mocks.hasPermission.mockResolvedValue(false);
    mocks.statusAction.mockResolvedValue({
      success: true,
      data: { coreServicesHealthy: true, overall: false },
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("degraded");
  });

  it("reports degraded with HTTP 200 when an integration fails even though core and worker are healthy", async () => {
    mocks.hasPermission.mockResolvedValue(false);
    mocks.statusAction.mockResolvedValue({
      success: true,
      data: {
        coreServicesHealthy: true,
        overall: true,
        integrationsHealthy: false,
      },
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("degraded");
    expect(body).not.toHaveProperty("data");
  });

  it("reports healthy only when core, worker and integrations are all healthy", async () => {
    mocks.hasPermission.mockResolvedValue(false);
    mocks.statusAction.mockResolvedValue({
      success: true,
      data: {
        coreServicesHealthy: true,
        overall: true,
        integrationsHealthy: true,
      },
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("healthy");
  });

  it("returns 500 when the status check fails for anonymous callers", async () => {
    mocks.hasPermission.mockResolvedValue(false);
    mocks.statusAction.mockResolvedValue({
      success: false,
      error: "Failed to check system health",
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ success: false, status: "unhealthy" });
  });
});
