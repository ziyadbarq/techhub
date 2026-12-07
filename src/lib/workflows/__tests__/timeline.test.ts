import { describe, expect, it } from "vitest";

import {
  describeTimeline,
  formatDuration,
  riyadhDate,
  riyadhDay,
  riyadhShortDay,
  riyadhTime,
  type TimelineAuditEntry,
  type TimelineContext,
} from "../timeline";

const users: Record<string, string> = {
  u1: "Sara Alarifi",
  u2: "Fahad Alswhaim",
  u3: "Noura Alqahtani",
};
const steps: Record<string, string> = {
  s1: "Line manager approval",
  s2: "Implementation",
};

const ctx: TimelineContext = {
  stepNameOf: (id) => (id ? (steps[id] ?? null) : null),
  stepNameOfKey: (key) => key.replace(/_/g, " "),
  userName: (id) => users[id] ?? null,
  holdReason: (id) => (id === "h1" ? "Waiting for the vendor" : null),
  outcomeCode: () => null,
  assigneesOf: (id) => (id === "s1" ? ["u2"] : []),
};

const at = (minute: number) => new Date(Date.UTC(2026, 10, 29, 8, minute));
let n = 0;
const entry = (
  action: string,
  minute: number,
  extra: Partial<TimelineAuditEntry> = {},
): TimelineAuditEntry => ({
  id: `e${++n}`,
  action,
  createdAt: at(minute),
  stepInstanceId: null,
  actorName: "Preview Admin",
  actorSystem: null,
  payload: {},
  ...extra,
});

describe("describeTimeline", () => {
  it("reads as sentences with step and people names, never keys", () => {
    const items = describeTimeline(
      [
        entry("request.submit", 0, { payload: { fieldKeys: ["a"] } }),
        // Same moment as the submit; must come after it.
        entry("step.activate", 0, {
          stepInstanceId: "s1",
          payload: { stepKey: "manager_approval", stepType: "APPROVAL" },
        }),
        entry("step.reassign", 5, {
          stepInstanceId: "s1",
          payload: {
            toUserId: "u2",
            fromUserIds: ["u1"],
            toWasAssigned: false,
          },
        }),
        entry("step.approve", 65, {
          stepInstanceId: "s1",
          actorName: "Fahad Alswhaim",
          actorSystem: "email_action_token",
          payload: { action: "APPROVE", comment: "Looks fine" },
        }),
        entry("step.activate", 65, {
          stepInstanceId: "s2",
          payload: { stepKey: "implementation", stepType: "EXECUTION" },
        }),
        entry("step.unassigned", 65, {
          stepInstanceId: "s2",
          payload: { stepKey: "implementation", stepType: "EXECUTION" },
        }),
        entry("request.hold", 70, { payload: { holdReasonId: "h1" } }),
        entry("request.cancel", 80, {
          payload: { outcome: "WITHDRAWN", note: "Not needed" },
        }),
      ],
      ctx,
    );

    expect(items.map((i) => [i.title, i.step])).toEqual([
      ["Submitted the request", null],
      ["Started", "Line manager approval"],
      ["Reassigned", "Line manager approval"],
      ["Approved", "Line manager approval"],
      ["Started", "Implementation"],
      ["Put on hold", null],
      ["Cancelled the request", null],
    ]);
    // Who it started with: the people it was later taken from.
    expect(items[1].lines).toEqual(["With Sara Alarifi."]);
    expect(items[1].by).toBeNull();
    expect(items[2].lines).toEqual([
      "Now with Fahad Alswhaim.",
      "Taken from Sara Alarifi.",
    ]);
    expect(items[3].via).toBe("by email");
    expect(items[3].quote).toEqual({ label: "Comment", text: "Looks fine" });
    expect(items[3].waitedMs).toBe(65 * 60_000);
    // "No one assigned" is folded into the step's start.
    expect(items[4].tone).toBe("warning");
    expect(items[4].lines[0]).toMatch(/form's owner or an admin/);
    expect(items[5].quote?.text).toBe("Waiting for the vendor");
    expect(items[6].badge).toBe("Withdrawn");

    const text = JSON.stringify(items);
    expect(text).not.toMatch(
      /[a-z]+\.[a-z_]+"|_[a-z]|APPROVAL|EXECUTION|WITHDRAWN"/,
    );
  });

  it("explains a skipped step with the service's name", () => {
    const [item] = describeTimeline(
      [
        entry("step.skip", 0, {
          payload: {
            stepKey: "manager_approval",
            reason: "SERVICE_DOES_NOT_REQUIRE_MANAGER_APPROVAL",
            serviceName: "Jira ITSM",
          },
        }),
      ],
      ctx,
    );
    expect(item.title).toBe("Skipped");
    expect(item.step).toBe("manager approval");
    expect(item.lines).toEqual([
      "Jira ITSM doesn't need the manager's approval.",
    ]);
  });

  it("never shows an unknown action's key", () => {
    const [item] = describeTimeline([entry("step.something_new", 0)], ctx);
    expect(item.title).toBe("Updated the request");
  });
});

describe("formatDuration", () => {
  it("reads naturally", () => {
    expect(formatDuration(0.2)).toBe("less than a minute");
    expect(formatDuration(5)).toBe("5 minutes");
    expect(formatDuration(65)).toBe("1 h 5 min");
    expect(formatDuration(120)).toBe("2 hours");
    expect(formatDuration(60 * 24 * 2)).toBe("2 days");
    expect(formatDuration(60 * 27)).toBe("1 day 3 hours");
  });
});

describe("Riyadh time", () => {
  it("shows Riyadh time whatever the server's zone", () => {
    const at = new Date("2026-11-29T08:05:09Z");
    expect(riyadhTime(at)).toBe("11:05");
    expect(riyadhTime(at, true)).toBe("11:05:09");
    expect(riyadhDay(at)).toBe("Sunday, 29 November 2026");
  });

  it("moves to the next day after 21:00 UTC", () => {
    const late = new Date("2026-11-29T22:30:00Z");
    expect(riyadhDay(late)).toBe("Monday, 30 November 2026");
    expect(riyadhShortDay(late)).toBe("Mon, 30 Nov 2026");
    expect(riyadhDate(late)).toBe("2026-11-30");
    expect(riyadhTime(late)).toBe("01:30");
  });
});
