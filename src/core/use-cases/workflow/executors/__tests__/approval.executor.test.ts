import { describe, expect, it, vi } from "vitest";

import { InvalidStateError } from "@/core/domain/workflow";
import type { ExecCtx } from "@/core/repositories/workflow";
import { ApprovalStepExecutor } from "../approval.executor";

function makeExec(options: {
  actorUserId?: string | null;
  snapshotCount?: number;
  existingApprovals?: Array<{ id: string; actorUserId: string | null }>;
}): ExecCtx {
  const existing = options.existingApprovals ?? [];
  const tx = {
    auditEntry: {
      findFirst: vi.fn(
        async ({ where }: { where: { actorUserId: string } }) =>
          existing.find((e) => e.actorUserId === where.actorUserId) ?? null,
      ),
      findMany: vi.fn(async () => existing),
    },
    assigneeSnapshot: {
      count: vi.fn(async () => options.snapshotCount ?? 1),
    },
  };
  return {
    tx: tx as unknown as ExecCtx["tx"],
    ctx: { userId: options.actorUserId ?? "user-1" },
    requestId: "req-1",
    stepInstanceId: "step-1",
    fieldValues: {},
  };
}

describe("ApprovalStepExecutor", () => {
  const executor = new ApprovalStepExecutor();

  it("advances immediately under ANY policy", async () => {
    const result = await executor.handleAction(
      { type: "APPROVAL", assignees: [], multiAssigneePolicy: "ANY" },
      "APPROVE",
      makeExec({ snapshotCount: 3, existingApprovals: [] }),
    );
    expect(result).toEqual({ kind: "ADVANCE" });
  });

  it("records vote until ALL assignees approve, then advances", async () => {
    const first = await executor.handleAction(
      { type: "APPROVAL", assignees: [], multiAssigneePolicy: "ALL" },
      "APPROVE",
      makeExec({
        actorUserId: "user-1",
        snapshotCount: 2,
        existingApprovals: [],
      }),
    );
    expect(first).toEqual({ kind: "RECORDED" });

    const second = await executor.handleAction(
      { type: "APPROVAL", assignees: [], multiAssigneePolicy: "ALL" },
      "APPROVE",
      makeExec({
        actorUserId: "user-2",
        snapshotCount: 2,
        existingApprovals: [{ id: "a1", actorUserId: "user-1" }],
      }),
    );
    expect(second).toEqual({ kind: "ADVANCE" });
  });

  it("rejects double-voting by the same user on a multi-assignee step", async () => {
    await expect(
      executor.handleAction(
        { type: "APPROVAL", assignees: [], multiAssigneePolicy: "ALL" },
        "APPROVE",
        makeExec({
          actorUserId: "user-1",
          snapshotCount: 2,
          existingApprovals: [{ id: "a1", actorUserId: "user-1" }],
        }),
      ),
    ).rejects.toThrow(InvalidStateError);
  });

  it("counts distinct actors for MAJORITY and QUORUM policies", async () => {
    const recorded = await executor.handleAction(
      {
        type: "APPROVAL",
        assignees: [],
        multiAssigneePolicy: "QUORUM",
        quorum: 3,
      },
      "APPROVE",
      makeExec({
        actorUserId: "user-2",
        snapshotCount: 4,
        // Even if duplicate rows existed from legacy data, distinct actors = 1
        existingApprovals: [
          { id: "a1", actorUserId: "user-1" },
          { id: "a2", actorUserId: "user-1" },
        ],
      }),
    );
    expect(recorded).toEqual({ kind: "RECORDED" });
  });

  it("blocks REJECT when allowReject is false", async () => {
    await expect(
      executor.handleAction(
        { type: "APPROVAL", assignees: [], allowReject: false },
        "REJECT",
        makeExec({}),
      ),
    ).rejects.toThrow(InvalidStateError);
  });
});
