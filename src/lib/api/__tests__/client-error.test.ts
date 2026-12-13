import { describe, expect, it } from "vitest";

import { formatErrorReport, parseApiError } from "../client-error";

describe("parseApiError", () => {
  it("parses structured JSON error envelopes", async () => {
    const res = new Response(
      JSON.stringify({
        error: "DB_TRANSACTION_TIMEOUT",
        message: "The operation timed out.",
        detail: "Prisma P2028: Transaction already closed",
        hint: "Check System Health.",
        requestId: "req_abc123",
      }),
      {
        status: 504,
        headers: { "content-type": "application/json" },
      },
    );

    const parsed = await parseApiError(res);
    expect(parsed).toMatchObject({
      status: 504,
      error: "DB_TRANSACTION_TIMEOUT",
      message: "The operation timed out.",
      detail: "Prisma P2028: Transaction already closed",
      hint: "Check System Health.",
      requestId: "req_abc123",
    });
  });

  it("falls back cleanly on non-JSON 500 HTML responses", async () => {
    const res = new Response("<html>500 Internal Server Error</html>", {
      status: 500,
      statusText: "Internal Server Error",
      headers: { "content-type": "text/html" },
    });

    const parsed = await parseApiError(res, "Action failed");
    expect(parsed).toMatchObject({
      status: 500,
      error: "HTTP_500",
      message: "Action failed (HTTP 500 Internal Server Error)",
    });
  });

  it("surfaces a plain-text gateway reason as the detail", async () => {
    const res = new Response("upstream request timeout", {
      status: 504,
      statusText: "Gateway Timeout",
      headers: { "content-type": "text/plain" },
    });

    const parsed = await parseApiError(res, "Health check failed");
    expect(parsed).toMatchObject({
      status: 504,
      error: "HTTP_504",
      detail: "upstream request timeout",
    });
  });

  it("formats a copyable diagnostic report", () => {
    const report = formatErrorReport({
      status: 504,
      error: "DB_TRANSACTION_TIMEOUT",
      message: "Timed out",
      detail: "Prisma P2028",
      hint: "Check Graph",
      requestId: "req_123",
      url: "https://techhub.prod.barq.com/api/workflow/step-instances/1/actions",
    });

    expect(report).toContain("Error: Timed out");
    expect(report).toContain("Code: DB_TRANSACTION_TIMEOUT (HTTP 504)");
    expect(report).toContain("Detail: Prisma P2028");
    expect(report).toContain("Hint: Check Graph");
    expect(report).toContain("Request ID: req_123");
  });
});
