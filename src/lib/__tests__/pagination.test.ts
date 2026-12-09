import { describe, it, expect } from "vitest";
import {
  COMPACT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE,
  MAX_EXPORT_LIMIT,
  MAX_PAGE_SIZE,
  PaginationSchema,
  VALID_PAGE_SIZES,
  clampPageSize,
  parseLimitParam,
} from "@/lib/pagination";

describe("pagination helpers", () => {
  it("exports canonical page-size constants", () => {
    expect(VALID_PAGE_SIZES).toEqual([10, 20, 50, 100]);
    expect(DEFAULT_PAGE_SIZE).toBe(20);
    expect(COMPACT_PAGE_SIZE).toBe(10);
    expect(MAX_PAGE_SIZE).toBe(100);
    expect(MAX_EXPORT_LIMIT).toBe(10_000);
  });

  describe("PaginationSchema", () => {
    it("applies defaults when omitted", () => {
      expect(PaginationSchema.parse({})).toEqual({
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
      });
    });

    it("coerces valid numeric strings", () => {
      expect(PaginationSchema.parse({ page: "3", pageSize: "50" })).toEqual({
        page: 3,
        pageSize: 50,
      });
    });

    it("rejects zero, negative, non-integer, and oversized values", () => {
      expect(() => PaginationSchema.parse({ page: 0 })).toThrow();
      expect(() => PaginationSchema.parse({ page: -2 })).toThrow();
      expect(() => PaginationSchema.parse({ pageSize: 0 })).toThrow();
      expect(() => PaginationSchema.parse({ pageSize: -10 })).toThrow();
      expect(() => PaginationSchema.parse({ pageSize: 101 })).toThrow();
      expect(() => PaginationSchema.parse({ pageSize: 12.5 })).toThrow();
    });
  });

  describe("parseLimitParam", () => {
    it("falls back to defaultLimit for null, undefined, empty, or NaN", () => {
      expect(parseLimitParam(null, 50, 200)).toBe(50);
      expect(parseLimitParam(undefined, 50, 200)).toBe(50);
      expect(parseLimitParam("", 50, 200)).toBe(50);
      expect(parseLimitParam("   ", 50, 200)).toBe(50);
      expect(parseLimitParam("abc", 50, 200)).toBe(50);
      expect(parseLimitParam("Infinity", 50, 200)).toBe(50);
    });

    it("clamps negative, zero, and oversized values into [1, maxLimit]", () => {
      expect(parseLimitParam("-5", 50, 200)).toBe(1);
      expect(parseLimitParam("0", 50, 200)).toBe(1);
      expect(parseLimitParam("9999", 50, 200)).toBe(200);
      expect(parseLimitParam("75", 50, 200)).toBe(75);
      expect(parseLimitParam("42.9", 50, 200)).toBe(42);
    });
  });

  describe("clampPageSize", () => {
    it("clamps valid numbers and falls back on invalid inputs", () => {
      expect(clampPageSize(50)).toBe(50);
      expect(clampPageSize(500)).toBe(MAX_PAGE_SIZE);
      expect(clampPageSize(0)).toBe(DEFAULT_PAGE_SIZE);
      expect(clampPageSize(-10)).toBe(DEFAULT_PAGE_SIZE);
      expect(clampPageSize(Number.NaN)).toBe(DEFAULT_PAGE_SIZE);
      expect(clampPageSize(Number.NaN, 10)).toBe(10);
    });
  });
});
