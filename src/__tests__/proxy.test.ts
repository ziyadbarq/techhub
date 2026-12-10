// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { config, proxy } from "../proxy";

function request(
  path: string,
  options?: { cookie?: string; headers?: Record<string, string> },
): NextRequest {
  const headers: Record<string, string> = { ...options?.headers };
  if (options?.cookie) {
    headers.cookie = options.cookie;
  }
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: Object.keys(headers).length > 0 ? headers : undefined,
  });
}

const SESSION = "better-auth.session_token=session-value";
const SECURE_SESSION = "__Secure-better-auth.session_token=session-value";

function isPassThrough(response: Response): boolean {
  return response.headers.get("x-middleware-next") === "1";
}

describe("proxy", () => {
  it("redirects anonymous page requests to login with a return path", async () => {
    const response = await proxy(request("/dashboard"));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/dashboard");
  });

  it("preserves query strings in the login return path", async () => {
    const response = await proxy(
      request("/workflows/admin/emails?status=failed&page=2"),
    );

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe(
      "/workflows/admin/emails?status=failed&page=2",
    );
  });

  it.each([SESSION, SECURE_SESSION])(
    "lets requests with a session cookie through to protected pages",
    async (cookie) => {
      const response = await proxy(request("/dashboard", { cookie }));

      expect(isPassThrough(response)).toBe(true);
    },
  );

  it("treats an empty session cookie value as unauthenticated", async () => {
    const response = await proxy(
      request("/dashboard", { cookie: "better-auth.session_token=" }),
    );

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
  });

  it.each(["/", "/login", "/login?from=%2Fworkflows", "/register", "/setup"])(
    "lets %s pass through even when a session cookie is present (prevents stale-cookie loops)",
    async (path) => {
      const response = await proxy(request(path, { cookie: SESSION }));

      expect(isPassThrough(response)).toBe(true);
      expect(response.status).not.toBe(307);
    },
  );

  it.each([
    "/",
    "/health",
    "/login",
    "/register",
    "/setup",
    "/verify-email",
    "/forgot-password",
    "/reset-password",
    "/auth/two-factor",
    "/auth/blocked",
    "/maintenance",
    "/feature-disabled",
    "/unauthorized",
  ])("passes public page %s through without a session", async (path) => {
    const response = await proxy(request(path));

    expect(isPassThrough(response)).toBe(true);
  });

  it.each([
    "/health-admin",
    "/maintenance-windows",
    "/login-audit",
    "/setup-wizard",
  ])("does not treat prefix-colliding route %s as public", async (path) => {
    const response = await proxy(request(path));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe(path);
  });

  it.each([
    "/logos/barq-icon-black.png",
    "/logos/logo-black.svg",
    "/uploads/avatars/user-1.webp",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
  ])("serves public static file %s without a session", async (path) => {
    const response = await proxy(request(path));

    expect(isPassThrough(response)).toBe(true);
  });

  it.each([
    "/admin/users/alice@barq.com",
    "/assets/server.txt",
    "/workflows/requests/export.json",
  ])(
    "still redirects dynamic app routes containing dots or extensions (%s) when unauthenticated",
    async (path) => {
      const response = await proxy(request(path));

      expect(response.status).toBe(307);
      const location = new URL(response.headers.get("location") ?? "");
      expect(location.pathname).toBe("/login");
      expect(location.searchParams.get("from")).toBe(path);
    },
  );

  it.each([
    "/api/system-health",
    "/api/workflow/cron/sla-tick",
    "/api/workflow/events/req-1/approve",
  ])("leaves API route %s to its own authentication", async (path) => {
    const response = await proxy(request(path));

    expect(isPassThrough(response)).toBe(true);
    expect(response.status).not.toBe(307);
  });

  it("generates and propagates x-request-id and x-correlation-id headers", async () => {
    const passThrough = await proxy(request("/health"));
    const generatedId = passThrough.headers.get("x-request-id");
    expect(generatedId).toMatch(/^req_\d+_[a-z0-9]{10}$/);
    expect(passThrough.headers.get("x-correlation-id")).toBe(generatedId);
    expect(passThrough.headers.get("x-middleware-request-x-request-id")).toBe(
      generatedId,
    );
    expect(
      passThrough.headers.get("x-middleware-request-x-correlation-id"),
    ).toBe(generatedId);

    const redirected = await proxy(
      request("/dashboard", {
        headers: {
          "x-request-id": "req_upstream_123",
          "x-correlation-id": "corr_upstream_456",
        },
      }),
    );
    expect(redirected.status).toBe(307);
    expect(redirected.headers.get("x-request-id")).toBe("req_upstream_123");
    expect(redirected.headers.get("x-correlation-id")).toBe(
      "corr_upstream_456",
    );
  });

  it("does not exclude /public* app routes in matcher", () => {
    expect(config.matcher).toEqual([
      "/((?!_next/static|_next/image|favicon\\.ico$).*)",
    ]);
  });
});
