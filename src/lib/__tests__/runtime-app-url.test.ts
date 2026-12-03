import { afterEach, describe, expect, it, vi } from "vitest";

import { getRuntimeAppUrl } from "../runtime-app-url";

afterEach(() => vi.unstubAllEnvs());

describe("getRuntimeAppUrl", () => {
  it("uses the current runtime URL and removes trailing slashes", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://dev.example///");
    expect(getRuntimeAppUrl()).toBe("https://dev.example");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://prod.example/");
    expect(getRuntimeAppUrl()).toBe("https://prod.example");
  });

  it.each([
    "",
    "not a url",
    "ftp://example.com",
    "https://example.com/path",
    "https://example.com/?q=1",
  ])("rejects a missing or invalid origin: %s", (value) => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", value);
    expect(() => getRuntimeAppUrl()).toThrow("NEXT_PUBLIC_APP_URL");
  });
});
