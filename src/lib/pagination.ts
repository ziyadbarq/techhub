import { z } from "zod";

/**
 * Canonical page-size options across all DataTable instances.
 */
export const VALID_PAGE_SIZES = [10, 20, 50, 100] as const;

/** Default page size for primary list pages. */
export const DEFAULT_PAGE_SIZE = 20;

/** Default page size for compact embedded/detail tab tables. */
export const COMPACT_PAGE_SIZE = 10;

/** Hard upper bound for paginated list queries. */
export const MAX_PAGE_SIZE = 100;

/** Hard upper bound for synchronous CSV/data exports. */
export const MAX_EXPORT_LIMIT = 10_000;

export type ValidPageSize = (typeof VALID_PAGE_SIZES)[number];

/**
 * Shared Zod schema for server-side paginated list actions.
 * Enforces page >= 1 and 1 <= pageSize <= MAX_PAGE_SIZE.
 */
export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

export type PaginationInput = z.input<typeof PaginationSchema>;
export type PaginationParams = z.output<typeof PaginationSchema>;

/**
 * Safely parses a `limit` query parameter into a bounded positive integer.
 * Falls back to `defaultLimit` when missing, empty, or non-numeric, and clamps
 * the result to `[1, maxLimit]`.
 */
export function parseLimitParam(
  raw: string | null | undefined,
  defaultLimit: number,
  maxLimit: number,
): number {
  const safeDefault = Math.min(
    Math.max(1, Math.trunc(defaultLimit)),
    Math.max(1, Math.trunc(maxLimit)),
  );
  if (raw === null || raw === undefined || raw.trim() === "") {
    return safeDefault;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return safeDefault;
  }
  return Math.min(
    Math.max(1, Math.trunc(parsed)),
    Math.max(1, Math.trunc(maxLimit)),
  );
}

/**
 * Clamps a client/URL pageSize value into `[1, MAX_PAGE_SIZE]`.
 * Falls back to `fallback` when non-finite or <= 0.
 */
export function clampPageSize(
  size: number,
  fallback: number = DEFAULT_PAGE_SIZE,
): number {
  if (!Number.isFinite(size) || size <= 0) {
    return fallback;
  }
  return Math.min(Math.max(1, Math.trunc(size)), MAX_PAGE_SIZE);
}
