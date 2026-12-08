/**
 * CSV Template Generation
 * Generates template CSV files for asset import
 */

import { format } from "date-fns";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

const ASSET_IMPORT_HEADERS = [
  "assetTag*",
  "categoryCode*",
  "ownerEmail",
  "modelCode",
  "vendorCode",
  "serialNumber",
  "purchaseDate",
  "purchaseCost",
  "currency",
  "stockLocationCode",
  "lifecycleStateCode",
  "owningCompanyCode",
  "depreciationModel",
  "depreciationStart",
  "depreciationEnd",
  "note",
];

const ASSET_IMPORT_INSTRUCTIONS = [
  "Required: Unique asset identifier",
  "Required: Asset category code (must exist)",
  "Optional: Person email to assign the asset to (must exist if provided)",
  "Optional: Asset model code (must exist if provided)",
  "Optional: Vendor code (must exist if provided)",
  "Optional: Manufacturer serial number",
  "Optional: Format YYYY-MM-DD",
  "Optional: Numeric value",
  "Optional: 3-letter ISO code (USD, EUR, etc.)",
  "Optional: Stock location code (must exist if provided)",
  "Optional: Lifecycle state code (must exist if provided)",
  "Optional: Owning company code - see Reference sheet (e.g. BARQ, AOUN)",
  "Optional: Depreciation model name",
  "Optional: Format YYYY-MM-DD",
  "Optional: Format YYYY-MM-DD",
  "Optional: Additional notes",
];

const ASSET_IMPORT_EXAMPLE_ROW = [
  "LAPTOP-001",
  "LAPTOP",
  "ahmed@barq.com",
  "MBP-M3",
  "APPLE",
  "C02XYZ123ABC",
  "2024-01-15",
  "2499.99",
  "USD",
  "HQ-WAREHOUSE",
  "IN-USE",
  "BARQ",
  "STRAIGHT-LINE",
  "2024-01-15",
  "2027-01-15",
  "Executive laptop for CEO",
];

/**
 * Download asset CSV import template
 */
export function downloadAssetCSVTemplate(): void {
  // Escape CSV fields
  const escapeCSVField = (field: string): string => {
    if (
      field.includes(",") ||
      field.includes('"') ||
      field.includes("\n") ||
      field.includes("\r")
    ) {
      return `"${field.replace(/"/g, '""')}"`;
    }
    return field;
  };

  // Build CSV with header, instructions, and example
  const csvRows = [
    ASSET_IMPORT_HEADERS.map(escapeCSVField).join(","),
    ASSET_IMPORT_INSTRUCTIONS.map(escapeCSVField).join(","),
    ASSET_IMPORT_EXAMPLE_ROW.map(escapeCSVField).join(","),
  ];

  const csv = csvRows.join("\n");

  // Add UTF-8 BOM for Excel compatibility
  const bom = "\uFEFF";
  const csvWithBOM = bom + csv;

  // Create blob and download
  const blob = new Blob([csvWithBOM], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `asset-import-template-${format(new Date(), "yyyy-MM-dd")}.csv`;
  link.style.display = "none";

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Clean up
  URL.revokeObjectURL(url);
}

/**
 * Codes the importer accepts, grouped for the template's Reference sheet.
 * Passing real values lets someone fill the template without guessing codes.
 */
export interface AssetTemplateReferenceData {
  owningCompanies?: Array<{ code: string; name: string }>;
  categories?: Array<{ code: string; name: string }>;
  stockLocations?: Array<{ code: string; name: string }>;
  lifecycleStates?: Array<{ code: string; name: string }>;
}

/**
 * Build the "Reference" sheet rows: one section per code list.
 */
function buildReferenceRows(reference: AssetTemplateReferenceData): string[][] {
  const sections: Array<{
    column: string;
    title: string;
    items?: Array<{ code: string; name: string }>;
  }> = [
    {
      column: "owningCompanyCode",
      title: "Owning companies",
      items: reference.owningCompanies,
    },
    {
      column: "categoryCode*",
      title: "Asset categories",
      items: reference.categories,
    },
    {
      column: "stockLocationCode",
      title: "Stock locations",
      items: reference.stockLocations,
    },
    {
      column: "lifecycleStateCode",
      title: "Lifecycle states",
      items: reference.lifecycleStates,
    },
  ];

  const rows: string[][] = [
    ["Column", "Valid code", "Name"],
    [
      "Copy a code from this sheet into the matching column on the Assets sheet.",
      "",
      "",
    ],
    ["", "", ""],
  ];

  for (const section of sections) {
    if (!section.items || section.items.length === 0) continue;

    rows.push([section.title, "", ""]);
    for (const item of section.items) {
      rows.push([section.column, item.code, item.name]);
    }
    rows.push(["", "", ""]);
  }

  return rows;
}

/**
 * Download asset Excel import template.
 *
 * @param reference - Live codes to list on the Reference sheet. Omit to get the
 *   bare template; the sheet is then skipped rather than shown empty.
 */
export async function downloadAssetExcelTemplate(
  reference: AssetTemplateReferenceData = {},
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Assets");

  worksheet.addRow(ASSET_IMPORT_HEADERS);
  worksheet.addRow(ASSET_IMPORT_INSTRUCTIONS);
  worksheet.addRow(ASSET_IMPORT_EXAMPLE_ROW);

  worksheet.columns = ASSET_IMPORT_HEADERS.map((header) => ({
    width: Math.max(header.length + 4, 18),
  }));

  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: ASSET_IMPORT_HEADERS.length },
  };

  const referenceRows = buildReferenceRows(reference);
  if (referenceRows.length > 3) {
    const referenceSheet = workbook.addWorksheet("Reference");
    for (const row of referenceRows) {
      referenceSheet.addRow(row);
    }
    referenceSheet.columns = [{ width: 24 }, { width: 22 }, { width: 40 }];
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(
    blob,
    `asset-import-template-${format(new Date(), "yyyy-MM-dd")}.xlsx`,
  );
}
