import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  peek: vi.fn(),
  consume: vi.fn(),
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({ get: () => mocks }),
}));
vi.mock("@/lib/features/server", () => ({
  isFeatureEnabled: vi.fn().mockResolvedValue(true),
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn().mockResolvedValue("user-1"),
}));

import { GET, POST } from "../route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("workflow email token pages", () => {
  it("uses same-origin links even when the runtime public URL is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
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
    const getResponse = await GET({} as never, context);
    expect(getResponse.status).toBe(200);
    expect(await getResponse.text()).toContain(
      'href="/workflows/requests/request-1"',
    );

    const postResponse = await POST(
      { formData: async () => new FormData() } as never,
      context,
    );
    expect(postResponse.status).toBe(200);
    expect(mocks.consume).toHaveBeenCalledOnce();
    expect(await postResponse.text()).toContain(
      'href="/workflows/requests/request-1"',
    );
  });
});
