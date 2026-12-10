/**
 * Shared Redis Connection Factory for BullMQ
 *
 * Centralizes IORedis connection options and lifecycle logging across
 * BullMQ queues and workers.
 */

import IORedis, { type Redis } from "ioredis";

export interface QueueRedisLogger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, error?: Error, meta?: Record<string, unknown>): void;
}

/**
 * Creates a BullMQ-compatible IORedis connection with exponential retry strategy
 * and structured lifecycle logging.
 */
export function createQueueRedisConnection(
  redisUrl: string,
  logger: QueueRedisLogger,
  label: string,
): Redis {
  const connection: Redis = new IORedis(redisUrl, {
    maxRetriesPerRequest: null, // Required by BullMQ for blocking commands
    enableReadyCheck: false,
    enableOfflineQueue: true,
    retryStrategy: (times: number) => Math.min(times * 100, 3000),
  });

  connection.on("error", (error: Error) => {
    logger.error(`[${label}] Redis connection error`, error);
  });

  connection.on("connect", () => {
    logger.info(`[${label}] Connected to Redis`);
  });

  connection.on("ready", () => {
    logger.info(`[${label}] Redis connection ready`);
  });

  connection.on("close", () => {
    // Expected on graceful shutdown; real failures are reported via "error" and retries via "reconnecting".
    logger.info(`[${label}] Redis connection closed`);
  });

  connection.on("reconnecting", () => {
    logger.info(`[${label}] Reconnecting to Redis...`);
  });

  return connection;
}
