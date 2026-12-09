/**
 * XLSX Export Utilities
 *
 * Functions for exporting data to Excel format using ExcelJS.
 */

import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { format } from "date-fns";

export interface AssetExportInput {
  assetTag: string;
  serialNumber?: string | null;
  categoryName?: string | null;
  modelName?: string | null;
  vendorName?: string | null;
  owningCompanyName?: string | null;
  stockLocationName?: string | null;
  lifecycleStateName?: string | null;
  condition?: string | null;
  note?: string | null;
  createdAt: string | Date;
  attributes?: Record<string, unknown> | null;
}

function formatCustomFieldValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (value instanceof Date) {
    return format(value, "yyyy-MM-dd");
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Export assets to XLSX format
 */
export async function exportAssetsToXLSX<T extends AssetExportInput>(
  assets: T[],
  options?: {
    filename?: string;
  },
): Promise<void> {
  if (assets.length === 0) {
    return;
  }

  const customFieldKeys = new Set<string>();
  for (const asset of assets) {
    if (asset.attributes && typeof asset.attributes === "object") {
      for (const key of Object.keys(asset.attributes)) {
        customFieldKeys.add(key);
      }
    }
  }
  const sortedCustomFieldKeys = Array.from(customFieldKeys).sort();

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Assets");

  const coreColumns = [
    { header: "Asset Tag", key: "Asset Tag", width: 15 },
    { header: "Serial Number", key: "Serial Number", width: 20 },
    { header: "Category", key: "Category", width: 15 },
    { header: "Model", key: "Model", width: 20 },
    { header: "Vendor", key: "Vendor", width: 15 },
    { header: "Company", key: "Company", width: 15 },
    { header: "Location", key: "Location", width: 15 },
    { header: "Status", key: "Status", width: 12 },
    { header: "Condition", key: "Condition", width: 10 },
    { header: "Notes", key: "Notes", width: 30 },
    { header: "Created At", key: "Created At", width: 18 },
    ...sortedCustomFieldKeys.map((key) => ({
      header: key,
      key,
      width: 15,
    })),
  ];
  worksheet.columns = coreColumns;

  for (const asset of assets) {
    const row: Record<string, string> = {
      "Asset Tag": asset.assetTag,
      "Serial Number": asset.serialNumber || "",
      Category: asset.categoryName || "",
      Model: asset.modelName || "",
      Vendor: asset.vendorName || "",
      Company: asset.owningCompanyName || "",
      Location: asset.stockLocationName || "",
      Status: asset.lifecycleStateName || "",
      Condition: asset.condition || "",
      Notes: asset.note || "",
      "Created At": asset.createdAt
        ? format(new Date(asset.createdAt), "yyyy-MM-dd HH:mm")
        : "",
    };

    for (const key of sortedCustomFieldKeys) {
      row[key] = formatCustomFieldValue(asset.attributes?.[key]);
    }
    worksheet.addRow(row);
  }

  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEEEEEE" },
  };

  const excelBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([excelBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const filename =
    options?.filename || `assets-export-${format(new Date(), "yyyy-MM-dd")}`;
  saveAs(blob, `${filename}.xlsx`);
}

/**
 * Generic function to export any data array to XLSX
 */
export async function exportToXLSX<T extends Record<string, unknown>>(
  data: T[],
  options: {
    filename: string;
    sheetName?: string;
    columnWidths?: number[];
  },
): Promise<void> {
  if (data.length === 0) {
    return;
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(options.sheetName || "Data");

  const keys = Object.keys(data[0]);
  worksheet.columns = keys.map((key, idx) => ({
    header: key,
    key,
    width: options.columnWidths?.[idx] ?? 18,
  }));

  for (const item of data) {
    worksheet.addRow(item);
  }

  const excelBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([excelBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  saveAs(blob, `${options.filename}.xlsx`);
}
