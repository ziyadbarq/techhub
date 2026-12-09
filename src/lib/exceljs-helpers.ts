import type ExcelJS from "exceljs";

/**
 * Convert an ExcelJS cell value to a primitive string/number/boolean/Date.
 */
export function extractCellValue(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return value.toISOString().split("T")[0];
  }
  if (typeof value === "object") {
    if ("result" in value && value.result !== undefined) {
      return extractCellValue(value.result as ExcelJS.CellValue);
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text;
    }
    return String(value);
  }
  return value;
}

/**
 * Convert the first worksheet of an ExcelJS workbook into an array of row objects
 * keyed by the header row (row 1), matching SheetJS `sheet_to_json({ defval: "" })`.
 */
export function worksheetToJson(
  worksheet: ExcelJS.Worksheet,
): Record<string, unknown>[] {
  const headerRow = worksheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = String(extractCellValue(cell.value) ?? "").trim();
  });

  const rows: Record<string, unknown>[] = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    if (!row.hasValues) continue;
    const obj: Record<string, unknown> = {};
    for (let col = 1; col < headers.length; col++) {
      const key = headers[col];
      if (!key) continue;
      const cellVal = row.getCell(col).value;
      obj[key] =
        cellVal === null || cellVal === undefined
          ? ""
          : extractCellValue(cellVal);
    }
    rows.push(obj);
  }
  return rows;
}
