import { describe, expect, it } from "vitest";
import { sanitizeAlertContext } from "../admin-alert-context";

describe("sanitizeAlertContext", () => {
  it("redacts secret-looking keys at any depth", () => {
    const result = sanitizeAlertContext({
      userId: "u1",
      password: "hunter2",
      nested: { apiKey: "abc", accessToken: "xyz", note: "kept" },
      headers: { Authorization: "Bearer 123", cookie: "session=1" },
    });

    expect(result).toEqual({
      userId: "u1",
      password: "[REDACTED]",
      nested: { apiKey: "[REDACTED]", accessToken: "[REDACTED]", note: "kept" },
      headers: { Authorization: "[REDACTED]", cookie: "[REDACTED]" },
    });
  });

  it("keeps the per-user issue list intact", () => {
    const result = sanitizeAlertContext({
      errors: [
        { azureAdId: "a1", email: "x@barq.com", error: "Manager missing" },
      ],
    });

    expect(result).toEqual({
      errors: [
        { azureAdId: "a1", email: "x@barq.com", error: "Manager missing" },
      ],
    });
  });

  it("converts errors to name, message and a short stack", () => {
    const error = new Error("boom");
    const result = sanitizeAlertContext({ err: error });
    const err = result.err as { name: string; message: string; stack: string };

    expect(err.name).toBe("Error");
    expect(err.message).toBe("boom");
    expect(err.stack.split("\n").length).toBeLessThanOrEqual(10);
  });

  it("truncates long strings and long arrays", () => {
    const long = "x".repeat(5000);
    const items = Array.from({ length: 80 }, (_, i) => i);
    const result = sanitizeAlertContext({ long, items });

    expect((result.long as string).length).toBeLessThan(2010);
    expect(result.items).toHaveLength(50);
  });

  it("stops at the depth limit and survives circular references", () => {
    const circular: Record<string, unknown> = { name: "loop" };
    circular.self = circular;

    const result = sanitizeAlertContext({ circular });

    expect(JSON.stringify(result)).toContain("[truncated]");
  });

  it("returns an empty object for missing context and drops non-JSON values", () => {
    expect(sanitizeAlertContext()).toEqual({});
    expect(
      sanitizeAlertContext({ fn: () => 1, n: Number.NaN, when: new Date(0) }),
    ).toEqual({ n: null, when: "1970-01-01T00:00:00.000Z" });
  });
});
