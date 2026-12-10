/**
 * CSV cell sanitization with spreadsheet formula-injection protection.
 *
 * Neutralizes leading `=`, `+`, `-`, `@`, `\t`, or `\r` characters so exported
 * CSVs cannot execute formulas when opened in Excel or LibreOffice.
 */
export function formatCsvCell(value: string): string {
  if (!value) return "";
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Sanitize a dynamic segment before interpolating into a Content-Disposition
 * filename header.
 */
export function sanitizeFilenameSegment(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  return cleaned || "export";
}
