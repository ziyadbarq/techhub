import { describe, expect, it } from "vitest";

import {
  matchesSearch,
  rowSearchText,
  searchTerms,
} from "../data-table-search";

const warranty = {
  id: "w1",
  policyReference: "POL-2026-001",
  asset: { assetTag: "LAP-0042", model: { name: "ThinkPad X1" } },
  vendor: { name: "Café Systems" },
  cost: 1250,
  endDate: new Date("2027-03-01T00:00:00Z"),
  isActive: true,
};

const find = (query: string, record: unknown = warranty, columns = []) =>
  matchesSearch(rowSearchText(record, columns), searchTerms(query));

describe("DataTable search", () => {
  it("finds a row by a field that isn't the first column", () => {
    expect(find("POL-2026")).toBe(true);
    expect(find("lap-0042")).toBe(true);
    expect(find("thinkpad")).toBe(true);
  });

  it("ignores case and accents, and needs every word", () => {
    expect(find("cafe systems")).toBe(true);
    expect(find("systems cafe")).toBe(true);
    expect(find("cafe dell")).toBe(false);
  });

  it("matches numbers and dates", () => {
    expect(find("1250")).toBe(true);
    expect(find("2027-03")).toBe(true);
  });

  it("does not match true/false flags as words", () => {
    expect(find("true")).toBe(false);
  });

  it("searches values the columns compute", () => {
    expect(find("expired", { id: "x" }, ["Expired" as never])).toBe(true);
  });

  it("treats an empty query as no search", () => {
    expect(searchTerms("   ")).toEqual([]);
    expect(searchTerms(undefined)).toEqual([]);
  });
});
