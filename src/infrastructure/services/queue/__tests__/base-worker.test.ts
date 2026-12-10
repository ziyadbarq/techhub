import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  workerCtor: vi.fn(),
  workerOn: vi.fn(),
  workerClose: vi.fn().mockResolvedValue(undefined),
  redisQuit: vi.fn().mockResolvedValue("OK"),
}));

vi.mock("bullmq", () => ({
  Worker: class MockWorker {
    constructor(
      queueName: string,
      processor: unknown,
      options: Record<string, unknown>,
    ) {
      mocks.workerCtor(queueName, processor, options);
    }
    on = mocks.workerOn;
    close = mocks.workerClose;
  },
}));

vi.mock("../redis-connection", () => ({
  createQueueRedisConnection: vi.fn(() => ({
    quit: mocks.redisQuit,
  })),
}));

vi.mock("@/infrastructure/config/env", () => ({
  env: { REDIS_URL: "redis://localhost:6379" },
}));

import { BaseWorker } from "../base-worker";

describe("BaseWorker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forwards lockDuration, stalledInterval, and maxStalledCount to BullMQ Worker", async () => {
    const worker = new BaseWorker({
      queueName: "backups",
      concurrency: 1,
      settings: {
        lockDuration: 300_000,
        lockRenewTime: 150_000,
        stalledInterval: 10_000,
        maxStalledCount: 2,
      },
    });

    await worker.start();

    expect(mocks.workerCtor).toHaveBeenCalledWith(
      "backups",
      expect.any(Function),
      expect.objectContaining({
        concurrency: 1,
        lockDuration: 300_000,
        lockRenewTime: 150_000,
        stalledInterval: 10_000,
        maxStalledCount: 2,
      }),
    );

    await worker.stop();
    expect(mocks.workerClose).toHaveBeenCalledTimes(1);
    expect(mocks.redisQuit).toHaveBeenCalledTimes(1);
  });
});
