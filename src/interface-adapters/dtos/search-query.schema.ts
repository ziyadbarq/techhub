/**
 * Shared Zod schemas for search query validation.
 * Enforces trimming and a sensible maximum length across all search inputs.
 */

import { z } from "zod";

export const MAX_SEARCH_QUERY_LENGTH = 200;

export const SearchQuerySchema = z
  .string()
  .trim()
  .max(
    MAX_SEARCH_QUERY_LENGTH,
    `Search query must be ${MAX_SEARCH_QUERY_LENGTH} characters or less`,
  );

export const OptionalSearchQuerySchema = SearchQuerySchema.optional();
