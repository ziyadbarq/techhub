import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { NotFoundError as DomainNotFoundError } from "@/core/domain/errors/not-found.error";
import { InsufficientPermissionsError } from "@/core/domain/errors/rbac-errors";
import {
  ForbiddenError,
  InvalidStateError,
  NotFoundError as WorkflowNotFoundError,
} from "@/core/domain/workflow";

vi.mock("server-only", () => ({}));
vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: () => ({
      warn: vi.fn(),
      error: vi.fn(),
    }),
  }),
}));

import { handleApiError } from "../error-handler";

describe("handleApiError", () => {
  it("maps WorkflowEngineError NotFound to 404", async () => {
    const res = handleApiError(new WorkflowNotFoundError("Step", "step_1"), {
      route: "POST /api/workflow/step-instances/[id]/actions",
      requestId: "req_test1",
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toMatchObject({
      error: "NOT_FOUND",
      requestId: "req_test1",
    });
  });

  it("maps WorkflowEngineError Forbidden to 403 and InvalidState to 400", async () => {
    const res403 = handleApiError(new ForbiddenError("Not allowed"), {
      route: "POST /api/test",
      requestId: "req_403",
    });
    expect(res403.status).toBe(403);

    const res400 = handleApiError(new InvalidStateError("Already closed"), {
      route: "POST /api/test",
      requestId: "req_400",
    });
    expect(res400.status).toBe(400);
  });

  it("maps ZodError to 400 with issues", async () => {
    const parsed = z.object({ action: z.enum(["APPROVE"]) }).safeParse({});
    expect(parsed.success).toBe(false);
    const res = handleApiError(parsed.error, {
      route: "POST /api/test",
      requestId: "req_zod",
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("INVALID_INPUT");
    expect(Array.isArray(body.issues)).toBe(true);
  });

  it("maps InsufficientPermissionsError to 403 with required permission hint", async () => {
    const res = handleApiError(
      new InsufficientPermissionsError("workflows:requests:act", "user_1"),
      { route: "POST /api/test", requestId: "req_perm" },
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toMatchObject({
      error: "FORBIDDEN",
      hint: "Required permission: workflows:requests:act",
      requestId: "req_perm",
    });
  });

  it("maps DomainNotFoundError to 404", async () => {
    const res = handleApiError(new DomainNotFoundError("Request", "r1"), {
      route: "GET /api/test",
      requestId: "req_dom",
    });
    expect(res.status).toBe(404);
  });

  it("maps Prisma P2028 transaction timeout to 504 with diagnostic detail and hint", async () => {
    const err = Object.assign(new Error("Transaction already closed"), {
      code: "P2028",
    });
    const res = handleApiError(err, {
      route: "POST /api/workflow/step-instances/[id]/actions",
      requestId: "req_p2028",
    });
    expect(res.status).toBe(504);
    const body = await res.json();
    expect(body).toMatchObject({
      error: "DB_TRANSACTION_TIMEOUT",
      detail: "Prisma P2028: Transaction already closed",
      requestId: "req_p2028",
    });
    expect(body.hint).toBeTruthy();
  });

  it("maps Prisma P2002 to 409", async () => {
    const err = Object.assign(new Error("Unique constraint failed"), {
      code: "P2002",
    });
    const res = handleApiError(err, {
      route: "POST /api/test",
      requestId: "req_p2002",
    });
    expect(res.status).toBe(409);
  });

  it("maps network/timeout errors to 502", async () => {
    const res = handleApiError(
      new Error("Microsoft Graph sendMail timed out after 15000ms"),
      { route: "POST /api/test", requestId: "req_net" },
    );
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error).toBe("UPSTREAM_UNAVAILABLE");
  });

  it("maps unexpected errors to 500 with message, detail, and requestId", async () => {
    const res = handleApiError(new Error("Unexpected boom"), {
      route: "POST /api/test",
      requestId: "req_500",
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toMatchObject({
      error: "INTERNAL_SERVER_ERROR",
      message: "Unexpected boom",
      detail: "Error: Unexpected boom",
      requestId: "req_500",
    });
  });
});
