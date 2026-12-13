// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SystemHealthPage } from "../SystemHealthPage";

afterEach(() => vi.unstubAllGlobals());

it("shows the gateway reason when the health endpoint returns plain text", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response("upstream request timeout", {
        status: 504,
        statusText: "Gateway Timeout",
        headers: { "content-type": "text/plain" },
      }),
    ),
  );

  render(<SystemHealthPage />);

  expect(
    await screen.findByText(
      "Health check failed (HTTP 504 Gateway Timeout): upstream request timeout",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/is not valid JSON/)).toBeNull();
  expect(screen.queryByText("Operational")).toBeNull();
});

it("never reports Operational when the health request fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network down")));

  render(<SystemHealthPage />);

  expect(
    await screen.findByText("Unable to load health status"),
  ).toBeTruthy();
  expect(screen.queryByText("Operational")).toBeNull();
});

it("shows storage diagnostics from an authenticated unhealthy response", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        success: true,
        status: "unhealthy",
        data: {
          coreServicesHealthy: false,
          overall: false,
          integrationsHealthy: true,
          storage: {
            backend: "gcs",
            healthy: false,
            message: "Bucket check failed",
          },
          database: { connected: true },
          redis: { connected: true },
          environment: { valid: true, missing: [] },
          migrations: { applied: true, pending: 0 },
          worker: { active: true, queue: "maintenance" },
          msGraphSSO: { configured: false, connected: false },
          intune: { configured: false, connected: false },
          email: { configured: false, connected: false },
          seeding: {
            initialized: true,
            organizationUnits: 1,
            locations: 1,
            vendors: 1,
            featureFlags: 1,
            services: 1,
          },
        },
      }),
    }),
  );
  render(<SystemHealthPage />);
  expect(await screen.findByText("Bucket check failed")).toBeTruthy();
  expect(screen.getByText("File Storage")).toBeTruthy();
  expect(screen.queryByText("Unable to load health status")).toBeNull();
});
