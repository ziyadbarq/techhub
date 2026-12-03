/**
 * Search for DataTable: one box that finds a row by anything it shows.
 *
 * A row matches when every word typed appears somewhere in it — any
 * column's value or any text on the record itself, including nested
 * records (an asset's tag, a vendor's name). Case and accents are ignored,
 * so "cafe" finds "Café" and "ahmed ali" finds "Ali, Ahmed".
 */

const MAX_DEPTH = 3;

/** Lower case, without accents or extra spaces. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a query, normalized. Empty when there is nothing to find. */
export function searchTerms(query: unknown): string[] {
  if (typeof query !== "string") return [];
  const text = normalizeSearchText(query);
  return text ? text.split(" ") : [];
}

function collect(value: unknown, out: string[], depth: number): void {
  if (value === null || value === undefined) return;
  if (typeof value === "string") {
    if (value) out.push(value);
    return;
  }
  if (typeof value === "number" || typeof value === "bigint") {
    out.push(String(value));
    return;
  }
  if (typeof value === "boolean") return;
  if (value instanceof Date) {
    if (!Number.isNaN(value.getTime())) out.push(value.toISOString());
    return;
  }
  if (depth >= MAX_DEPTH || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collect(item, out, depth + 1);
    return;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    collect(item, out, depth + 1);
  }
}

/** All the searchable text of a row, normalized once. */
export function rowSearchText(
  record: unknown,
  columnValues: readonly unknown[] = [],
): string {
  const parts: string[] = [];
  for (const value of columnValues) collect(value, parts, 0);
  collect(record, parts, 0);
  return normalizeSearchText(parts.join(" \u0001 "));
}

/** Every term appears in the row's text. */
export function matchesSearch(text: string, terms: readonly string[]): boolean {
  return terms.every((term) => text.includes(term));
}
