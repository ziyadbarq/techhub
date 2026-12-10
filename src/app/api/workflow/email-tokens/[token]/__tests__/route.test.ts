import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  peek: vi.fn(),
  consume: vi.fn(),
  getCurrentUserId: vi.fn(),
  isFeatureEnabled: vi.fn(),
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({ get: () => mocks }),
}));
vi.mock("@/lib/features/server", () => ({
  isFeatureEnabled: (...args: unknown[]) => mocks.isFeatureEnabled(...args),
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: (...args: unknown[]) => mocks.getCurrentUserId(...args),
}));

import { GET, POST } from "../route";

beforeEach(() => {
  mocks.isFeatureEnabled.mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("workflow email token route", () => {
  it("redirects signed-out GET requests to login with return path to email-action page", async () => {
    mocks.getCurrentUserId.mockResolvedValue(null);
    const context = { params: Promise.resolve({ token: "tok123" }) };
    const response = await GET(
      { url: "https://techhub.test/api/workflow/email-tokens/tok123" } as never,
      context,
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://techhub.test/login?from=%2Fworkflows%2Femail-action%2Ftok123",
    );
  });

  it("redirects signed-in GET requests to the email-action confirmation page", async () => {
    mocks.getCurrentUserId.mockResolvedValue("user-1");
    const context = { params: Promise.resolve({ token: "tok123" }) };
    const response = await GET(
      { url: "https://techhub.test/api/workflow/email-tokens/tok123" } as never,
      context,
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://techhub.test/workflows/email-action/tok123",
    );
  });

  it("uses same-origin links on POST even when runtime public URL is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    mocks.getCurrentUserId.mockResolvedValue("user-1");
    mocks.peek.mockResolvedValue({
      userId: "user-1",
      status: "ACTIVE",
      stepActive: true,
      action: "APPROVE",
      requestId: "request-1",
      referenceNumber: "REQ-1",
      formName: "Request",
      requesterName: "User",
    });
    const context = { params: Promise.resolve({ token: "token" }) };
    const postResponse = await POST(
      {
        headers: new Headers({
          host: "techhub.test",
          origin: "https://techhub.test",
        }),
        formData: async () => new FormData(),
      } as never,
      context,
    );
    expect(postResponse.status).toBe(200);
    expect(mocks.consume).toHaveBeenCalledOnce();
    expect(await postResponse.text()).toContain(
      'href="/workflows/requests/request-1"',
    );
  });

  it("blocks cross-origin POST requests", async () => {
    mocks.getCurrentUserId.mockResolvedValue("user-1");
    const context = { params: Promise.resolve({ token: "token" }) };
    const postResponse = await POST(
      {
        headers: new Headers({
          host: "techhub.test",
          origin: "https://evil.example",
        }),
        formData: async () => new FormData(),
      } as never,
      context,
    );
    expect(postResponse.status).toBe(403);
    expect(mocks.consume).not.toHaveBeenCalled();
  });
});
