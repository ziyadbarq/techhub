import { describe, expect, it, vi } from "vitest";

import type { Tx } from "@/core/repositories/workflow";
import { DelegationResolverService } from "../delegation-resolver.service";

function makeTx(links: Record<string, string>): Tx {
  return {
    delegation: {
      findFirst: vi.fn(async ({ where }: { where: { fromUserId: string } }) => {
        const toUserId = links[where.fromUserId];
        return toUserId ? { toUserId } : null;
      }),
    },
  } as unknown as Tx;
}

describe("DelegationResolverService", () => {
  const resolver = new DelegationResolverService();

  it("follows delegation chains up to 3 hops", async () => {
    const tx = makeTx({ u1: "u2", u2: "u3", u3: "u4", u4: "u5" });
    const res = await resolver.applyDelegations(tx, ["u1"]);
    expect(res.resolved).toEqual(["u4"]);
    expect(res.chains["u4"]).toEqual(["u1", "u2", "u3", "u4"]);
  });

  it("short-circuits cycles cleanly", async () => {
    const tx = makeTx({ u1: "u2", u2: "u1" });
    const res = await resolver.applyDelegations(tx, ["u1"]);
    expect(res.resolved).toEqual(["u2"]);
    expect(res.chains["u2"]).toEqual(["u1", "u2"]);
  });

  it("deduplicates resolved users when multiple assignees delegate to the same person", async () => {
    const tx = makeTx({ u1: "u3", u2: "u3" });
    const res = await resolver.applyDelegations(tx, ["u1", "u2"]);
    expect(res.resolved).toEqual(["u3"]);
  });
});
