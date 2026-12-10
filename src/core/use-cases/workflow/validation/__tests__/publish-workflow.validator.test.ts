import { describe, expect, it } from "vitest";

import type { WorkflowGraph } from "@/core/domain/workflow";
import { validateWorkflowForPublish } from "../publish-workflow.validator";

describe("validateWorkflowForPublish", () => {
  it("accepts a valid linear workflow", () => {
    const graph: WorkflowGraph = {
      start: "approve",
      steps: [
        {
          key: "approve",
          type: "APPROVAL",
          position: 0,
          config: {
            type: "APPROVAL",
            assignees: [{ kind: "REQUESTER_MANAGER" }],
          },
        },
      ],
    };
    const res = validateWorkflowForPublish(graph, []);
    expect(res.isValid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it("rejects invalid CONDITIONAL_BRANCH targets", () => {
    const graph: WorkflowGraph = {
      start: "branch",
      steps: [
        {
          key: "branch",
          type: "CONDITIONAL_BRANCH",
          position: 0,
          config: {
            type: "CONDITIONAL_BRANCH",
            branches: [
              {
                when: { const: true },
                goTo: "missing_step",
              },
            ],
            default: "also_missing",
          },
        },
      ],
    };
    const res = validateWorkflowForPublish(graph, []);
    expect(res.isValid).toBe(false);
    expect(res.errors.length).toBe(2);
  });

  it("rejects cycles among automatic steps", () => {
    const graph: WorkflowGraph = {
      start: "a",
      steps: [
        {
          key: "a",
          type: "AUTOMATION",
          position: 0,
          config: { type: "AUTOMATION", handler: "set_field" },
          next: { default: "b" },
        },
        {
          key: "b",
          type: "NOTIFICATION",
          position: 1,
          config: { type: "NOTIFICATION", templateKey: "t", recipients: [] },
          next: { default: "a" },
        },
      ],
    };
    const res = validateWorkflowForPublish(graph, []);
    expect(res.isValid).toBe(false);
    expect(res.errors.some((e) => e.includes("cycle"))).toBe(true);
  });
});
