import { describe, expect, it, vi, beforeEach } from "vitest";
import { PreviewDemoDataCleanupUseCase } from "../preview-demo-data-cleanup.use-case";
import { CleanupDemoDataUseCase } from "../cleanup-demo-data.use-case";
import type {
  DemoDataCleanupCounts,
  DemoDataCleanupPreview,
  DemoDataCleanupResult,
  IDemoDataCleanupRepository,
} from "@/core/repositories/demo-data-cleanup.repository.interface";
import type { ILoggerService } from "@/core/services";

const emptyCounts: DemoDataCleanupCounts = {
  persons: 2,
  assets: 3,
  assetAssignments: 2,
  assetKitCheckoutItems: 0,
  assetKitCheckouts: 0,
  assetReservationConflicts: 0,
  assetReservations: 1,
  auditLogs: 0,
  configurationItemsUnlinked: 0,
  dataOwnershipsUnlinked: 0,
  disposalApprovals: 0,
  disposalDocuments: 0,
  assetDisposals: 0,
  intuneDevicesUnlinked: 0,
  maintenanceRecords: 0,
  maintenanceSchedules: 0,
  serviceAssetsUnlinked: 0,
  serviceOwnerships: 0,
  stockMovements: 1,
  verificationItems: 0,
  verificationItemsUnlinked: 0,
  verificationCampaigns: 0,
  warranties: 1,
};

describe("Demo Data Cleanup Use Cases", () => {
  let mockRepo: {
    preview: ReturnType<typeof vi.fn>;
    execute: ReturnType<typeof vi.fn>;
  };
  let mockLogger: ILoggerService;

  beforeEach(() => {
    mockRepo = {
      preview: vi.fn(),
      execute: vi.fn(),
    };
    mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      child: vi.fn(),
      withTiming: vi.fn((_op: string, fn: () => unknown) => fn()),
    } as unknown as ILoggerService;
  });

  it("PreviewDemoDataCleanupUseCase returns dry-run preview from repository", async () => {
    const preview: DemoDataCleanupPreview = {
      totalConfiguredPersons: 21,
      totalConfiguredAssets: 64,
      matchedPersonEmails: ["a@barq.com", "b@barq.com"],
      matchedAssetTags: ["LAPTOP-000001", "LAPTOP-000002", "LAPTOP-000003"],
      protectedPersonEmails: [],
      protectedAssetTags: [],
      counts: emptyCounts,
      blockers: [],
      canApply: true,
    };
    mockRepo.preview.mockResolvedValue(preview);

    const useCase = new PreviewDemoDataCleanupUseCase(
      mockRepo as unknown as IDemoDataCleanupRepository,
      mockLogger,
    );

    const result = await useCase.execute();

    expect(result).toEqual(preview);
    expect(mockRepo.preview).toHaveBeenCalledTimes(1);
    expect(mockLogger.info).toHaveBeenCalledWith(
      "Previewing demo data cleanup",
    );
  });

  it("CleanupDemoDataUseCase executes cleanup and logs audit trail", async () => {
    const cleanupResult: DemoDataCleanupResult = {
      deletedPersonEmails: ["a@barq.com", "b@barq.com"],
      deletedAssetTags: ["LAPTOP-000001", "LAPTOP-000002", "LAPTOP-000003"],
      protectedPersonEmails: [],
      protectedAssetTags: [],
      counts: emptyCounts,
    };
    mockRepo.execute.mockResolvedValue(cleanupResult);

    const useCase = new CleanupDemoDataUseCase(
      mockRepo as unknown as IDemoDataCleanupRepository,
      mockLogger,
    );

    const result = await useCase.execute({ requestedBy: "admin-user-1" });

    expect(result).toEqual(cleanupResult);
    expect(mockRepo.execute).toHaveBeenCalledTimes(1);
    expect(mockLogger.warn).toHaveBeenCalledWith("Starting demo data cleanup", {
      requestedBy: "admin-user-1",
    });
    expect(mockLogger.warn).toHaveBeenCalledWith(
      "Demo data cleanup completed",
      {
        requestedBy: "admin-user-1",
        deletedAssets: 3,
        deletedPersons: 2,
      },
    );
  });
});
