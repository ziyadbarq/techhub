import { describe, expect, it } from "vitest";

import { describeActivity, groupActivities } from "../recent-activity";

let n = 0;
const at = (day: number, hour = 9) =>
  new Date(Date.UTC(2026, 10, day, hour)).toISOString();
const entry = (action: string, entityType: string, createdAt: string) => ({
  id: `a${++n}`,
  action,
  entityType,
  createdAt,
});

describe("describeActivity", () => {
  it("reads as a sentence, never as a key", () => {
    expect(
      describeActivity({
        action: "knowledge:folder:create",
        entityType: "knowledge_folder",
      }).text,
    ).toBe("Created a knowledge folder");
    expect(
      describeActivity({
        action: "knowledge:publish",
        entityType: "knowledge_article",
      }).text,
    ).toBe("Published a knowledge article");
    expect(
      describeActivity({ action: "UPDATE", entityType: "Asset" }).text,
    ).toBe("Edited an asset");
    expect(
      describeActivity({ action: "user_role:assign", entityType: "user-role" })
        .text,
    ).toBe("Assigned a role");
    expect(
      describeActivity({ action: "CREATE", entityType: "AssetModel" }).text,
    ).toBe("Created an asset model");
    expect(
      describeActivity({ action: "user:login", entityType: "user" }).text,
    ).toBe("Signed in");
  });

  it("counts a run", () => {
    expect(
      describeActivity(
        { action: "knowledge:folder:create", entityType: "knowledge_folder" },
        10,
      ).text,
    ).toBe("Created 10 knowledge folders");
    expect(
      describeActivity({ action: "DELETE", entityType: "category" }, 3).text,
    ).toBe("Deleted 3 categories");
    expect(
      describeActivity({ action: "user:login", entityType: "user" }, 4).text,
    ).toBe("Signed in 4 times");
  });

  it("says something plain for unknown and blocked actions", () => {
    expect(
      describeActivity({ action: "frobnicate", entityType: "vendor" }).text,
    ).toBe("Changed a vendor");
    expect(
      describeActivity({
        action: "user_role:assign_blocked",
        entityType: "user-role",
      }).text,
    ).toBe("Was stopped from changing a role");
  });
});

describe("groupActivities", () => {
  it("folds runs of the same action, newest first, keeping order", () => {
    const groups = groupActivities([
      ...Array.from({ length: 10 }, (_, i) =>
        entry("knowledge:folder:create", "knowledge_folder", at(10, i)),
      ),
      entry("knowledge:create", "knowledge_article", at(12)),
      entry("knowledge:publish", "knowledge_article", at(12, 10)),
      entry("knowledge:folder:create", "knowledge_folder", at(13)),
    ]);
    expect(groups.map((g) => [g.text, g.count])).toEqual([
      ["Created a knowledge folder", 1],
      ["Published a knowledge article", 1],
      ["Created a knowledge article", 1],
      ["Created 10 knowledge folders", 10],
    ]);
    expect(groups[3].latestAt).toBe(at(10, 9));
    expect(groups[3].earliestAt).toBe(at(10, 0));
  });
});
