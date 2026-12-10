import { describe, expect, it } from "vitest";

import { formatCsvCell, sanitizeFilenameSegment } from "../csv";

describe("formatCsvCell", () => {
  it("neutralizes spreadsheet formula prefixes", () => {
    expect(formatCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(formatCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(formatCsvCell("-2+3")).toBe("'-2+3");
    expect(formatCsvCell("@IMPORTXML()")).toBe("'@IMPORTXML()");
    expect(formatCsvCell("\t=1+1")).toBe("'\t=1+1");
  });

  it("quotes values containing commas, quotes, or newlines", () => {
    expect(formatCsvCell('hello, "world"')).toBe('"hello, ""world"""');
    expect(formatCsvCell("=1+1,2")).toBe('"\'=1+1,2"');
  });

  it("leaves safe strings untouched", () => {
    expect(formatCsvCell("REQ-2026-0001")).toBe("REQ-2026-0001");
    expect(formatCsvCell("")).toBe("");
  });
});

describe("sanitizeFilenameSegment", () => {
  it("strips header injection and path characters", () => {
    expect(sanitizeFilenameSegment('abc"; evil\r\n')).toBe("abc___evil__");
    expect(sanitizeFilenameSegment("../etc/passwd")).toBe("___etc_passwd");
    expect(sanitizeFilenameSegment("clx123_abc-4")).toBe("clx123_abc-4");
  });
});
