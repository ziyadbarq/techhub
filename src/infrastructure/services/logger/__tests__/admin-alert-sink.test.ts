import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const record = vi.fn();
const state = vi.hoisted(() => ({
  initialized: true,
  container: null as null | { get: (token: unknown) => unknown },
}));

vi.mock("@/lib/logger-state", () => ({
  isContainerInitialized: () => state.initialized,
  getContainerFromState: () => state.container,
}));

import { captureAdminAlert } from "../admin-alert-sink";

describe("captureAdminAlert", () => {
  beforeEach(() => {
    record.mockReset();
    record.mockResolvedValue(undefined);
    state.initialized = true;
    state.container = { get: () => ({ record }) };
    vi.stubEnv("NODE_ENV", "development");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("records a warning with module.function as the source", () => {
    captureAdminAlert("WARN", "Failed to link manager", {
      module: "UserSync",
      function: "linkManagers",
      requestId: "r1",
    });

    expect(record).toHaveBeenCalledWith({
      level: "WARN",
      source: "UserSync.linkManagers",
      message: "Failed to link manager",
      context: { requestId: "r1" },
    });
  });

  it("skips contexts marked skipAdminAlert", () => {
    captureAdminAlert("WARN", "Validation error in controller", {
      module: "Controller",
      function: "createAsset",
      skipAdminAlert: true,
    });

    expect(record).not.toHaveBeenCalled();
  });

  it("does nothing when the container is not initialised", () => {
    state.initialized = false;

    captureAdminAlert("ERROR", "boom", { module: "a", function: "b" });

    expect(record).not.toHaveBeenCalled();
  });

  it("never writes alerts from test runs", () => {
    vi.stubEnv("NODE_ENV", "test");

    captureAdminAlert("ERROR", "boom", { module: "a", function: "b" });

    expect(record).not.toHaveBeenCalled();
  });

  it("swallows recorder failures", async () => {
    record.mockRejectedValueOnce(new Error("db down"));

    expect(() =>
      captureAdminAlert("ERROR", "boom", { module: "a", function: "b" }),
    ).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
  });
});
