/**
 * Shared Prisma Search Query Helpers
 *
 * Provides safe, tokenized multi-word search predicates so queries like
 * "John Doe" match records where tokens span multiple columns (e.g. firstName + lastName).
 */

const DEFAULT_MAX_TOKENS = 5;

/**
 * Split a search query into trimmed, deduplicated whitespace tokens.
 */
export function tokenizeSearchQuery(
  query: string,
  maxTokens: number = DEFAULT_MAX_TOKENS,
): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return Array.from(new Set(tokens)).slice(0, maxTokens);
}

/**
 * Build a Prisma `AND` array of `OR` clauses where every whitespace token
 * must match at least one of the provided scalar string fields (case-insensitive).
 *
 * For single-token queries, returns `{ OR: [...] }` directly to keep SQL lean.
 */
export function buildTokenizedFieldWhere<TField extends string>(
  query: string,
  fields: readonly TField[],
  maxTokens: number = DEFAULT_MAX_TOKENS,
): Record<string, unknown> | null {
  const tokens = tokenizeSearchQuery(query, maxTokens);
  if (tokens.length === 0 || fields.length === 0) return null;

  const buildOrForToken = (token: string) => ({
    OR: fields.map((field) => ({
      [field]: { contains: token, mode: "insensitive" as const },
    })),
  });

  if (tokens.length === 1) {
    return buildOrForToken(tokens[0]);
  }

  return {
    AND: tokens.map(buildOrForToken),
  };
}
