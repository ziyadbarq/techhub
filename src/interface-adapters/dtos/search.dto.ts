/**
 * Search DTOs
 * Zod schemas for validating search inputs and outputs
 */

import { z } from "zod";
import { SEARCH_ENTITY_TYPES } from "@/core/domain/entities/search/search-result.entity";

export const SearchEntityTypeSchema = z.enum(SEARCH_ENTITY_TYPES);

/**
 * Search request validation schema
 */
export const SearchRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Search query must be at least 2 characters")
    .max(200, "Search query must be 200 characters or less"),
  entityTypes: z.array(SearchEntityTypeSchema).optional(),
  limit: z.number().int().min(1).max(50).optional().default(5),
});

export type SearchRequestDTO = z.infer<typeof SearchRequestSchema>;

/**
 * Individual search result schema
 */
export const SearchResultSchema = z.object({
  id: z.string(),
  entityType: SearchEntityTypeSchema,
  title: z.string(),
  subtitle: z.string().nullable(),
  metadata: z.record(z.string(), z.string()).nullable(),
  url: z.string(),
});

export type SearchResultDTO = z.infer<typeof SearchResultSchema>;
