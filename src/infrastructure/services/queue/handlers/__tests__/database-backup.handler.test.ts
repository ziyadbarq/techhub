import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DI_TOKENS } from "@/di/types";
import {
  BackupStage,
  BackupStatus,
} from "@/core/domain/entities/database-backup.entity";

const mocks = vi.hoisted(() => ({
  redisCtor: vi.fn(),
  redisConnect: vi.fn().mockResolvedValue(undefined),
  redisPublish: vi.fn().mockResolvedValue(1),
  redisQuit: vi.fn().mockResolvedValue("OK"),
  redisOn: vi.fn(),
  repository: {
    findById: vi.fn(),
    update: vi.fn().mockResolvedValue(undefined),
    updateProgress: vi.fn().mockResolvedValue(undefined),
  },
  backupService: {
    createBackupFile: vi.fn(),
    restoreFromBackup: vi.fn(),
  },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("ioredis", () => ({
  default: class MockRedis {
    status = "wait";
    constructor(url: string, opts: unknown) {
      mocks.redisCtor(url, opts);
    }
    on = mocks.redisOn;
    connect = mocks.redisConnect;
    publish = mocks.redisPublish;
    quit = mocks.redisQuit;
  },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.IDatabaseBackupRepository) {
        return mocks.repository;
      }
      if (token === DI_TOKENS.IDatabaseBackupService) {
        return mocks.backupService;
      }
      if (token === DI_TOKENS.ILoggerService) return mocks.logger;
      return null;
    },
  }),
}));

import {
  handleDatabaseBackup,
  handleDatabaseRestore,
} from "../database-backup.handler";

describe("database-backup.handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not allocate a Redis publisher when backup record is missing", async () => {
    mocks.repository.findById.mockResolvedValue(null);

    await expect(
      handleDatabaseBackup({
        id: "job-1",
        data: { backupId: "missing", filename: "b.sql", userId: "u1" },
        updateProgress: vi.fn(),
      } as never),
    ).rejects.toThrow("Backup missing not found");

    expect(mocks.redisCtor).not.toHaveBeenCalled();
  });

  it("publishes progress, updates completion, and quits Redis publisher", async () => {
    mocks.repository.findById.mockResolvedValue({ id: "b1" });
    mocks.backupService.createBackupFile.mockResolvedValue({
      filePath: "/backups/b.sql",
      durationSeconds: 3,
      fileSize: 1024,
      tableCount: 10,
      recordCount: 100,
    });

    await handleDatabaseBackup({
      id: "job-2",
      data: { backupId: "b1", filename: "b.sql", userId: "u1" },
      updateProgress: vi.fn(),
    } as never);

    expect(mocks.redisCtor).toHaveBeenCalledTimes(1);
    expect(mocks.redisOn).toHaveBeenCalledWith("error", expect.any(Function));
    expect(mocks.repository.update).toHaveBeenCalledWith(
      "b1",
      expect.objectContaining({
        status: BackupStatus.COMPLETED,
        stage: BackupStage.FINALIZING,
        percentage: 100,
      }),
    );
    expect(mocks.redisQuit).toHaveBeenCalledTimes(1);
  });

  it("does not allocate a Redis publisher on restore when backup is missing", async () => {
    mocks.repository.findById.mockResolvedValue(null);

    await expect(
      handleDatabaseRestore({
        id: "job-3",
        data: { backupId: "missing", filePath: "/b.sql", userId: "u1" },
        updateProgress: vi.fn(),
      } as never),
    ).rejects.toThrow("Backup missing not found");

    expect(mocks.redisCtor).not.toHaveBeenCalled();
  });
});
