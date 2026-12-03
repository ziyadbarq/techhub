import { describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";
import type { UserSyncFromGraphJobData } from "@/core/domain/jobs/job-data.types";
import { DI_TOKENS } from "@/di/types";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.SyncUsersFromGraphUseCase) {
        return { execute: mocks.execute };
      }
      if (token === DI_TOKENS.ILoggerService) return mocks.logger;
      return { findByCode: vi.fn().mockResolvedValue(null) };
    },
  }),
}));

import { handleUserSyncFromGraph } from "../handlers/user-sync-from-graph.handler";

describe("queued user sync", () => {
  it("passes single-person and dry-run options to the sync use case", async () => {
    const result = {
      created: 0,
      updated: 1,
      deactivated: 0,
      excluded: 0,
      errors: [],
    };
    mocks.execute.mockResolvedValue(result);
    const job = {
      id: "job-1",
      data: {
        targetAzureIds: ["entra-1"],
        dryRun: true,
        includeDisabled: true,
        deactivateMissing: false,
        defaultOrgUnitId: "unit-1",
      },
      updateProgress: vi.fn().mockResolvedValue(undefined),
    } as unknown as Job<UserSyncFromGraphJobData>;

    expect(await handleUserSyncFromGraph(job)).toEqual(result);
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        targetAzureIds: ["entra-1"],
        dryRun: true,
        includeDisabled: true,
        deactivateMissing: false,
        defaultOrgUnitId: "unit-1",
      }),
    );
  });
});
