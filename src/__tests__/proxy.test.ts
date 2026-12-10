// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

function request(path: string, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

const SESSION = "better-auth.session_token=session-value";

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

  it("lets requests with a session cookie through to protected pages", async () => {
    const response = await proxy(request("/dashboard", SESSION));

    expect(isPassThrough(response)).toBe(true);
  });

  it("redirects authenticated users away from login to the dashboard", async () => {
    const response = await proxy(request("/login", SESSION));

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
      "/dashboard",
    );
  });

  it.each([
    "/health",
    "/login",
    "/verify-email",
    "/forgot-password",
    "/reset-password",
    "/auth/two-factor",
    "/auth/blocked",
    "/maintenance",
  ])("passes public page %s through without a session", async (path) => {
    const response = await proxy(request(path));

    expect(isPassThrough(response)).toBe(true);
  });

  it.each([
    "/logos/barq-icon-black.png",
    "/logos/logo-black.svg",
    "/robots.txt",
  ])("serves public static file %s without a session", async (path) => {
    const response = await proxy(request(path));

    expect(isPassThrough(response)).toBe(true);
  });

  it("still redirects dynamic routes containing dots when unauthenticated", async () => {
    const response = await proxy(request("/admin/users/alice@barq.com"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?from=%2Fadmin%2Fusers%2Falice%40barq.com",
    );
  });

  it.each([
    "/api/system-health",
    "/api/workflow/cron/sla-tick",
    "/api/workflow/events/req-1/approve",
  ])("leaves API route %s to its own authentication", async (path) => {
    const response = await proxy(request(path));

    expect(isPassThrough(response)).toBe(true);
    expect(response.status).not.toBe(307);
  });
});
