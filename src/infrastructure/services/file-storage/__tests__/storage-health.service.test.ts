import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import { StorageHealthService } from "../storage-health.service";

const mocks = vi.hoisted(() => {
  const file = {
    save: vi.fn(),
    download: vi.fn(),
    delete: vi.fn(),
  };
  return { file, bucket: vi.fn(() => ({ file: vi.fn(() => file) })) };
});

vi.mock("@google-cloud/storage", () => ({
  Storage: vi.fn(function () {
    return { bucket: mocks.bucket };
  }),
}));

const logger = { error: vi.fn() } as unknown as ILoggerService;

describe("StorageHealthService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GCS_BUCKET_NAME", "test-bucket");
    vi.stubEnv("GCS_ATTACHMENTS_PREFIX", "test-prefix");
    let content: Buffer;
    mocks.file.save.mockImplementation(async (value: Buffer) => {
      content = value;
    });
    mocks.file.download.mockImplementation(async () => [content]);
    mocks.file.delete.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("writes, reads and deletes a unique object, coalescing and caching results", async () => {
    const service = new StorageHealthService(logger);
    const [first, second] = await Promise.all([
      service.check(),
      service.check(),
    ]);
    expect(first).toMatchObject({ backend: "gcs", healthy: true });
    expect(second).toEqual(first);
    expect(mocks.bucket).toHaveBeenCalledWith("test-bucket");
    expect(mocks.file.save).toHaveBeenCalledTimes(1);
    expect(mocks.file.download).toHaveBeenCalledTimes(1);
    expect(mocks.file.delete).toHaveBeenCalledTimes(1);
    await service.check();
    expect(mocks.file.save).toHaveBeenCalledTimes(1);
  });

  it("caches failures for 60 seconds and retries after expiry", async () => {
    vi.useFakeTimers();
    mocks.file.download.mockResolvedValueOnce([Buffer.from("incorrect")]);
    const service = new StorageHealthService(logger);
    expect((await service.check()).healthy).toBe(false);
    expect(mocks.file.delete).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59_999);
    expect((await service.check()).healthy).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await service.check()).healthy).toBe(true);
    expect(mocks.file.save).toHaveBeenCalledTimes(2);
  });

  it.each(["save", "download", "delete"] as const)(
    "reports %s failures and attempts cleanup",
    async (operation) => {
      mocks.file[operation].mockRejectedValueOnce(
        new Error("provider failure"),
      );
      const result = await new StorageHealthService(logger).check();
      expect(result.healthy).toBe(false);
      expect(mocks.file.delete).toHaveBeenCalledTimes(1);
    },
  );

  it("fails closed for missing prefix without touching the bucket", async () => {
    vi.stubEnv("GCS_ATTACHMENTS_PREFIX", "");
    const result = await new StorageHealthService(logger).check();
    expect(result).toMatchObject({ backend: "gcs", healthy: false });
    expect(mocks.bucket).not.toHaveBeenCalled();
  });

  it("does not delete an existing object when the create precondition fails", async () => {
    mocks.file.save.mockRejectedValueOnce(
      Object.assign(new Error("collision"), { code: 412 }),
    );
    expect((await new StorageHealthService(logger).check()).healthy).toBe(
      false,
    );
    expect(mocks.file.delete).not.toHaveBeenCalled();
  });

  it("identifies local mode without touching GCS", async () => {
    vi.stubEnv("GCS_BUCKET_NAME", "");
    const result = await new StorageHealthService(logger).check();
    expect(result).toMatchObject({ backend: "local", healthy: true });
    expect(result.message).toContain("not checked");
    expect(mocks.bucket).not.toHaveBeenCalled();
  });

  it("times out without losing cleanup when a delayed write settles", async () => {
    vi.useFakeTimers();
    let finishWrite!: () => void;
    mocks.file.save.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishWrite = resolve;
        }),
    );
    const service = new StorageHealthService(logger);
    const result = service.check();
    await vi.advanceTimersByTimeAsync(12_000);
    expect((await result).healthy).toBe(false);
    finishWrite();
    await vi.waitFor(() => expect(mocks.file.delete).toHaveBeenCalledTimes(1));
  });
});
