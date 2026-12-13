"use client";

import { toast } from "sonner";

export interface ParsedApiError {
  status: number;
  error: string;
  message: string;
  detail?: string;
  hint?: string;
  requestId?: string;
  url?: string;
}

/**
 * Safely parses a failed `fetch` Response into a structured error object.
 * Handles both JSON error envelopes from `handleApiError` and plain/HTML
 * error responses (such as Next.js 500 pages or reverse-proxy errors).
 */
export async function parseApiError(
  response: Response,
  fallbackMessage = "Request failed",
): Promise<ParsedApiError> {
  const status = response.status;
  const url = response.url || undefined;

  let body: Record<string, unknown> | null = null;
  let textDetail: string | undefined;
  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      body = (await response.json()) as Record<string, unknown>;
    } else if (contentType.includes("text/plain")) {
      // Gateways and proxies answer with a short plain-text reason, for
      // example "upstream request timeout". HTML pages are not echoed.
      const text = (await response.text()).trim();
      textDetail = text ? text.slice(0, 200) : undefined;
    }
  } catch {
    body = null;
  }

  if (body && typeof body === "object") {
    const errorCode =
      typeof body.error === "string" && body.error.trim()
        ? body.error
        : `HTTP_${status}`;
    const message =
      typeof body.message === "string" && body.message.trim()
        ? body.message
        : typeof body.error === "string" && body.error.trim()
          ? body.error
          : `${fallbackMessage} (HTTP ${status})`;
    const detail =
      typeof body.detail === "string" && body.detail.trim()
        ? body.detail
        : undefined;
    const hint =
      typeof body.hint === "string" && body.hint.trim() ? body.hint : undefined;
    const requestId =
      typeof body.requestId === "string" && body.requestId.trim()
        ? body.requestId
        : undefined;

    return {
      status,
      error: errorCode,
      message,
      detail,
      hint,
      requestId,
      url,
    };
  }

  const statusText = response.statusText?.trim();
  return {
    status,
    error: `HTTP_${status}`,
    message: statusText
      ? `${fallbackMessage} (HTTP ${status} ${statusText})`
      : `${fallbackMessage} (HTTP ${status})`,
    detail: textDetail,
    url,
  };
}

/**
 * Formats a `ParsedApiError` into a plain-text diagnostic report suitable
 * for copying into Slack/Teams or a support ticket.
 */
export function formatErrorReport(err: ParsedApiError): string {
  const lines = [
    `Error: ${err.message}`,
    `Code: ${err.error} (HTTP ${err.status})`,
  ];
  if (err.detail && err.detail !== err.message) {
    lines.push(`Detail: ${err.detail}`);
  }
  if (err.hint) {
    lines.push(`Hint: ${err.hint}`);
  }
  if (err.requestId) {
    lines.push(`Request ID: ${err.requestId}`);
  }
  if (err.url) {
    lines.push(`URL: ${err.url}`);
  }
  lines.push(`Time: ${new Date().toISOString()}`);
  return lines.join("\n");
}

/**
 * Displays a Sonner error toast with diagnostic details and a "Copy details"
 * action button so internal users can immediately share error reports.
 */
export function showApiErrorToast(err: ParsedApiError, title?: string): void {
  const heading = title ?? err.message;
  const parts: string[] = [];

  if (title && err.message && err.message !== title) {
    parts.push(err.message);
  }
  if (err.detail && err.detail !== err.message) {
    parts.push(err.detail);
  }
  if (err.hint) {
    parts.push(err.hint);
  }
  if (err.requestId) {
    parts.push(`Ref: ${err.requestId}`);
  }

  const description = parts.length > 0 ? parts.join(" · ") : undefined;
  const report = formatErrorReport(err);

  toast.error(heading, {
    description,
    duration: 10_000,
    action: {
      label: "Copy details",
      onClick: () => {
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          void navigator.clipboard.writeText(report).then(() => {
            toast.success("Error details copied to clipboard");
          });
        }
      },
    },
  });
}
