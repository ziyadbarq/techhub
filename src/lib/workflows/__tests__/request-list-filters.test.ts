import { describe, expect, it } from "vitest";

import {
  quickFilterOfStatus,
  quickFilterWhere,
  relativeTime,
  requestSearchWhere,
  resolveQuickFilter,
} from "../request-list-filters";

describe("resolveQuickFilter", () => {
  it("reads filter names, and old single statuses from links and saved filters", () => {
    expect(resolveQuickFilter("waiting")).toBe("waiting");
    expect(resolveQuickFilter("IN_REVIEW")).toBe("open");
    expect(resolveQuickFilter("SUBMITTED")).toBe("open");
    expect(resolveQuickFilter("DRAFT")).toBe("returned");
    expect(resolveQuickFilter("CLOSED")).toBe("completed");
    expect(resolveQuickFilter(undefined)).toBe("all");
    expect(resolveQuickFilter("nonsense")).toBe("all");
  });
  it("counts every status under one filter", () => {
    expect(quickFilterOfStatus("IN_PROGRESS")).toBe("open");
    expect(quickFilterOfStatus("ON_HOLD")).toBe("on_hold");
  });
});

describe("quickFilterWhere", () => {
  it("waiting = open and an active step assigned to the user", () => {
    expect(quickFilterWhere("waiting", "u1")).toEqual({
      status: { in: ["SUBMITTED", "IN_REVIEW", "IN_PROGRESS"] },
      stepInstances: {
        some: { status: "ACTIVE", snapshots: { some: { userId: "u1" } } },
      },
    });
    expect(quickFilterWhere("all", "u1")).toEqual({});
  });

  it("unassigned = open with an active step that has no assignee snapshots", () => {
    expect(quickFilterWhere("unassigned", "u1")).toEqual({
      status: { in: ["SUBMITTED", "IN_REVIEW", "IN_PROGRESS"] },
      stepInstances: {
        some: { status: "ACTIVE", snapshots: { none: {} } },
      },
    });
  });
});

describe("requestSearchWhere", () => {
  it("searches reference, form and requester, ignoring case; nothing when empty", () => {
    expect(requestSearchWhere("  ")).toEqual({});
    const where = requestSearchWhere("dr-2026") as { OR: unknown[] };
    expect(where.OR).toHaveLength(4);
    expect(where.OR[0]).toEqual({
      referenceNumber: { contains: "dr-2026", mode: "insensitive" },
    });
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  it("reads like people talk", () => {
    expect(relativeTime(new Date("2026-11-29T11:59:30Z"), now)).toBe(
      "just now",
    );
    expect(relativeTime(new Date("2026-11-29T11:40:00Z"), now)).toBe(
      "20 min ago",
    );
    expect(relativeTime(new Date("2026-11-29T09:00:00Z"), now)).toBe("3 h ago");
    expect(relativeTime(new Date("2026-11-28T10:00:00Z"), now)).toBe(
      "yesterday",
    );
    expect(relativeTime(new Date("2026-11-25T12:00:00Z"), now)).toBe(
      "4 days ago",
    );
    expect(relativeTime(new Date("2026-10-01T12:00:00Z"), now)).toBe("1 Oct");
  });
});
