import { randomUUID } from "node:crypto";
import { Storage } from "@google-cloud/storage";
import { inject, injectable } from "inversify";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type {
  IStorageHealthService,
  StorageHealth,
} from "@/core/services/storage-health.service.interface";
import { DI_TOKENS } from "@/di/types";
import {
  getGcsAttachmentsPrefix,
  getGcsBucketName,
} from "./gcs-file-storage.service";

const CACHE_MS = 60_000;
const REQUEST_TIMEOUT_MS = 3_000;
const PROBE_TIMEOUT_MS = 12_000;

@injectable()
export class StorageHealthService implements IStorageHealthService {
  private cached?: { key: string; expiresAt: number; result: StorageHealth };
  private pending?: { key: string; promise: Promise<StorageHealth> };

  constructor(
    @inject(DI_TOKENS.ILoggerService) private readonly logger: ILoggerService,
  ) {}

  check(): Promise<StorageHealth> {
    const bucket = getGcsBucketName();
    const key = `${bucket ?? ""}\0${process.env.GCS_ATTACHMENTS_PREFIX ?? ""}`;
    if (this.cached?.key === key && Date.now() < this.cached.expiresAt) {
      return Promise.resolve(this.cached.result);
    }
    if (this.pending?.key === key) return this.pending.promise;

    const promise = this.probe(bucket)
      .then((result) => {
        if (this.pending?.promise === promise) {
          this.cached = { key, expiresAt: Date.now() + CACHE_MS, result };
        }
        return result;
      })
      .finally(() => {
        if (this.pending?.promise === promise) this.pending = undefined;
      });
    this.pending = { key, promise };
    return promise;
  }

  private async probe(bucketName: string | undefined): Promise<StorageHealth> {
    if (!bucketName) {
      return {
        backend: "local",
        healthy: true,
        message: "Local storage selected; GCS was not checked",
      };
    }

    const start = performance.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const prefix = getGcsAttachmentsPrefix();
      const storage = new Storage({
        timeout: REQUEST_TIMEOUT_MS,
        retryOptions: { autoRetry: false },
      });
      const key = `${prefix}/.health-check/${randomUUID()}`;
      const file = storage.bucket(bucketName).file(key);
      const content = Buffer.from(randomUUID());

      const operation = (async () => {
        let failed = false;
        let failure: unknown;
        let written = false;
        try {
          await file.save(content, {
            resumable: false,
            timeout: REQUEST_TIMEOUT_MS,
            metadata: { cacheControl: "private, no-store" },
            preconditionOpts: { ifGenerationMatch: 0 },
          });
          written = true;
          const [read] = await file.download();
          if (!read.equals(content))
            throw new Error("Storage probe content mismatch");
        } catch (error) {
          failed = true;
          failure = error;
        }
        if (
          failed &&
          !written &&
          typeof failure === "object" &&
          failure !== null &&
          "code" in failure &&
          failure.code === 412
        ) {
          throw failure;
        }
        try {
          await file.delete({ ignoreNotFound: true });
        } catch (error) {
          this.logger.error(
            "Storage health probe cleanup failed",
            error instanceof Error ? error : new Error("Unknown cleanup error"),
            { objectKey: key },
          );
          if (!failed) failure = error;
          failed = true;
        }
        if (failed) throw failure;
      })();
      await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            this.logger.error(
              "Storage health probe timed out; cleanup may be required",
              new Error("Storage health probe timed out"),
              { objectKey: key },
            );
            reject(new Error("Storage health probe timed out"));
          }, PROBE_TIMEOUT_MS);
        }),
      ]);
      return {
        backend: "gcs",
        healthy: true,
        message: "Bucket read, write and delete checks passed",
        responseTimeMs: Math.round(performance.now() - start),
      };
    } catch (error) {
      this.logger.error(
        "Storage health check failed",
        error instanceof Error
          ? error
          : new Error("Unknown storage health error"),
      );
      return {
        backend: "gcs",
        healthy: false,
        message:
          "Bucket health check failed; check server logs and storage configuration",
        responseTimeMs: Math.round(performance.now() - start),
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
