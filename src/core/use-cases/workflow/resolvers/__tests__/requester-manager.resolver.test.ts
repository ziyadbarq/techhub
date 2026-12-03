import { describe, expect, it, vi } from "vitest";
import { RequesterManagerAssigneeResolver } from "../requester-manager.resolver";

describe("requester manager resolver", () => {
  it("does not assign an excluded manager even if they have an account", async () => {
    const tx = {
      person: {
        findFirst: vi.fn().mockResolvedValue({
          id: "requester",
          managerId: "manager",
          orgUnit: { managerId: null },
        }),
        findUnique: vi.fn().mockResolvedValue({
          userId: "manager-user",
          isActive: true,
          isExcluded: true,
        }),
      },
    };
    const result = await new RequesterManagerAssigneeResolver().resolve(
      {} as never,
      { tx, requesterId: "user" } as never,
    );
    expect(result).toEqual([]);
  });
});
