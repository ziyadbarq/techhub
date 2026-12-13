import "server-only";

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import {
  isConflictError,
  isDomainError,
  isNotFoundError,
} from "@/core/domain/errors/domain-errors";
import { InsufficientPermissionsError } from "@/core/domain/errors/rbac-errors";
import { WorkflowEngineError } from "@/core/domain/workflow";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";

export interface ApiErrorContext {
  route: string;
  userId?: string;
  requestId?: string;
  [key: string]: unknown;
}

export interface ApiErrorPayload {
  error: string;
  message: string;
  detail?: string;
  hint?: string;
  requestId: string;
  issues?: unknown[];
}

function getLogger(): ILoggerService | null {
  try {
    return getContainer().get<ILoggerService>(DI_TOKENS.ILoggerService);
  } catch {
    return null;
  }
}

function getPrismaCode(error: unknown): string | null {
  if (
    error instanceof Error &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string" &&
    /^P\d{4}$/.test((error as { code: string }).code)
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

function isNetworkOrTimeoutError(error: Error): boolean {
  if (error.name === "AbortError" || error.name === "TimeoutError") {
    return true;
  }
  const msg = error.message.toLowerCase();
  return (
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("econnrefused") ||
    msg.includes("enotfound") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed") ||
    msg.includes("network error")
  );
}

/**
 * Centralized error handler for Next.js API Route Handlers.
 *
 * Returns a consistent JSON error envelope with diagnostic details
 * (error code, message, detail, hint, requestId) suitable for an
 * internal enterprise app, and logs unexpected 5xx errors via DI logger
 * (which automatically feeds the Admin Alerts Inbox).
 */
export function handleApiError(
  error: unknown,
  context: ApiErrorContext,
): NextResponse<ApiErrorPayload> {
  const requestId = context.requestId ?? `req_${randomUUID().slice(0, 8)}`;
  const logger = getLogger();

  if (error instanceof WorkflowEngineError) {
    const status =
      error.code === "NOT_FOUND"
        ? 404
        : error.code === "FORBIDDEN"
          ? 403
          : 400;

    logger?.warn(`Workflow API error (${error.code})`, {
      ...context,
      requestId,
      skipAdminAlert: true,
      errorCode: error.code,
      errorMessage: error.message,
    });

    return NextResponse.json(
      {
        error: error.code,
        message: error.message,
        requestId,
      },
      { status },
    );
  }

  if (error instanceof ZodError) {
    const first = error.issues[0];
    const path = first?.path.join(".");
    const message = first
      ? path
        ? `${path}: ${first.message}`
        : first.message
      : "Invalid request input";

    logger?.warn("API validation error", {
      ...context,
      requestId,
      skipAdminAlert: true,
      issues: error.issues,
    });

    return NextResponse.json(
      {
        error: "INVALID_INPUT",
        message,
        issues: error.issues,
        requestId,
      },
      { status: 400 },
    );
  }

  if (error instanceof InsufficientPermissionsError) {
    logger?.warn("API permission denied", {
      ...context,
      requestId,
      skipAdminAlert: true,
      requiredPermission: error.requiredPermission,
    });

    return NextResponse.json(
      {
        error: "FORBIDDEN",
        message: "You don't have permission to perform this action.",
        detail: error.message,
        hint: `Required permission: ${error.requiredPermission}`,
        requestId,
      },
      { status: 403 },
    );
  }

  if (isDomainError(error)) {
    const status = isNotFoundError(error)
      ? 404
      : isConflictError(error)
        ? 409
        : 400;

    logger?.warn(`API domain error (${error.name})`, {
      ...context,
      requestId,
      skipAdminAlert: true,
      errorType: error.name,
      errorMessage: error.message,
    });

    return NextResponse.json(
      {
        error: error.name.toUpperCase(),
        message: error.message,
        requestId,
      },
      { status },
    );
  }

  const prismaCode = getPrismaCode(error);
  if (prismaCode && error instanceof Error) {
    if (prismaCode === "P2028") {
      logger?.error("Database transaction timed out", error, {
        ...context,
        requestId,
        prismaCode,
      });
      return NextResponse.json(
        {
          error: "DB_TRANSACTION_TIMEOUT",
          message:
            "The operation timed out while waiting on a database transaction.",
          detail: `Prisma ${prismaCode}: ${error.message}`,
          hint: "An external integration or slow query may have held the transaction open. Check System Health and pod logs.",
          requestId,
        },
        { status: 504 },
      );
    }

    if (prismaCode === "P2002") {
      logger?.warn("Database unique constraint violation", {
        ...context,
        requestId,
        skipAdminAlert: true,
        prismaCode,
        errorMessage: error.message,
      });
      return NextResponse.json(
        {
          error: "DUPLICATE_RECORD",
          message: "A record with the same unique value already exists.",
          detail: `Prisma ${prismaCode}: ${error.message}`,
          requestId,
        },
        { status: 409 },
      );
    }

    if (prismaCode === "P2003") {
      logger?.warn("Database foreign key constraint violation", {
        ...context,
        requestId,
        skipAdminAlert: true,
        prismaCode,
        errorMessage: error.message,
      });
      return NextResponse.json(
        {
          error: "REFERENCE_CONFLICT",
          message:
            "Cannot complete this operation because a referenced record is missing or still in use.",
          detail: `Prisma ${prismaCode}: ${error.message}`,
          requestId,
        },
        { status: 400 },
      );
    }

    if (prismaCode === "P2025") {
      logger?.warn("Database record not found", {
        ...context,
        requestId,
        skipAdminAlert: true,
        prismaCode,
        errorMessage: error.message,
      });
      return NextResponse.json(
        {
          error: "NOT_FOUND",
          message: "The requested record was not found.",
          detail: `Prisma ${prismaCode}: ${error.message}`,
          requestId,
        },
        { status: 404 },
      );
    }

    logger?.error(`Database error (${prismaCode})`, error, {
      ...context,
      requestId,
      prismaCode,
    });
    return NextResponse.json(
      {
        error: `DATABASE_ERROR_${prismaCode}`,
        message: "A database error occurred while processing the request.",
        detail: `Prisma ${prismaCode}: ${error.message}`,
        requestId,
      },
      { status: 500 },
    );
  }

  if (error instanceof Error) {
    if (error.name === "PrismaClientInitializationError") {
      logger?.error("Database connection error", error, {
        ...context,
        requestId,
      });
      return NextResponse.json(
        {
          error: "DATABASE_UNAVAILABLE",
          message: "Could not connect to the database.",
          detail: error.message,
          requestId,
        },
        { status: 503 },
      );
    }

    if (isNetworkOrTimeoutError(error)) {
      logger?.error("External service or network error", error, {
        ...context,
        requestId,
      });
      return NextResponse.json(
        {
          error: "UPSTREAM_UNAVAILABLE",
          message: "An external service timed out or could not be reached.",
          detail: `${error.name}: ${error.message}`,
          hint: "Check System Health for external integration connectivity (e.g. Microsoft Graph, Intune).",
          requestId,
        },
        { status: 502 },
      );
    }

    logger?.error("Unhandled API error", error, {
      ...context,
      requestId,
    });

    return NextResponse.json(
      {
        error: "INTERNAL_SERVER_ERROR",
        message: error.message || "An unexpected server error occurred.",
        detail: `${error.name}: ${error.message}`,
        requestId,
      },
      { status: 500 },
    );
  }

  const fallbackError = new Error(String(error));
  logger?.error("Unhandled non-Error API failure", fallbackError, {
    ...context,
    requestId,
    errorType: typeof error,
  });

  return NextResponse.json(
    {
      error: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred.",
      detail: String(error),
      requestId,
    },
    { status: 500 },
  );
}
