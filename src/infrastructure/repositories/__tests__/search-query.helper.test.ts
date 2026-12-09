import { describe, it, expect } from "vitest";
import {
  tokenizeSearchQuery,
  buildTokenizedFieldWhere,
} from "../search-query.helper";

describe("search-query.helper", () => {
  it("splits, trims, deduplicates, and caps tokens", () => {
    expect(tokenizeSearchQuery("   ")).toEqual([]);
    expect(tokenizeSearchQuery("  John   Doe  John ")).toEqual(["John", "Doe"]);
    expect(tokenizeSearchQuery("a b c d e f g", 5)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  it("builds a single OR clause for single-token queries", () => {
    expect(buildTokenizedFieldWhere("John", ["firstName", "lastName"])).toEqual(
      {
        OR: [
          { firstName: { contains: "John", mode: "insensitive" } },
          { lastName: { contains: "John", mode: "insensitive" } },
        ],
      },
    );
  });

  it("builds AND of OR clauses for multi-token queries so 'First Last' matches", () => {
    expect(
      buildTokenizedFieldWhere("John Doe", ["firstName", "lastName"]),
    ).toEqual({
      AND: [
        {
          OR: [
            { firstName: { contains: "John", mode: "insensitive" } },
            { lastName: { contains: "John", mode: "insensitive" } },
          ],
        },
        {
          OR: [
            { firstName: { contains: "Doe", mode: "insensitive" } },
            { lastName: { contains: "Doe", mode: "insensitive" } },
          ],
        },
      ],
    });
  });
});
