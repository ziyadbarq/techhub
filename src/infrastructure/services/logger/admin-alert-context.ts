/**
 * Admin alert context sanitizer
 *
 * Alerts are stored and shown to administrators, so the logged context is
 * copied into plain JSON with secret-looking keys redacted and size bounded.
 * Pino's own redaction only covers its top-level paths, so this runs as a
 * second, recursive pass.
 */

const SENSITIVE_KEY =
  /password|passwd|secret|token|api[-_]?key|authorization|cookie|session/i;
const MAX_DEPTH = 5;
const MAX_STRING_LENGTH = 2000;
const MAX_ARRAY_ITEMS = 50;
const MAX_STACK_LINES = 10;

export function sanitizeAlertContext(
  context?: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized = sanitizeValue(context ?? {}, 0);
  return isPlainObject(sanitized) ? sanitized : {};
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…`
      : value;
  }
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack?.split("\n").slice(0, MAX_STACK_LINES).join("\n"),
    };
  }
  if (typeof value !== "object") return undefined;
  if (depth >= MAX_DEPTH) return "[truncated]";

  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeValue(item, depth + 1) ?? null);
  }

  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    result[key] = SENSITIVE_KEY.test(key)
      ? "[REDACTED]"
      : sanitizeValue(child, depth + 1);
  }
  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
