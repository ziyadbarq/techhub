import "server-only";
import ExcelJS from "exceljs";

/** One-sheet .xlsx with readable column widths and a frozen header row. */
export async function rosterWorkbook(rows: string[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Services");

  for (const row of rows) {
    sheet.addRow(row);
  }

  sheet.columns = (rows[0] ?? []).map((_, col) => ({
    width: Math.min(
      70,
      Math.max(14, ...rows.map((row) => (row[col] ?? "").length + 2)),
    ),
  }));
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function xlsxResponseHeaders(fileName: string): HeadersInit {
  return {
    "Content-Type":
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "private, no-store",
  };
}
