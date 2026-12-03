import type { ISystemSetupRepository } from "@/core/repositories/system-setup-repository.interface";
import type { IStorageHealthService } from "@/core/services/storage-health.service.interface";
import type { SystemHealthCheckDto } from "@/core/dtos/system-setup.dto";

type CoreHealth = Pick<
  SystemHealthCheckDto,
  | "database"
  | "redis"
  | "environment"
  | "migrations"
  | "storage"
  | "coreServicesHealthy"
>;

export async function checkCoreHealth(
  repository: ISystemSetupRepository,
  storageService: IStorageHealthService,
): Promise<CoreHealth> {
  let databaseConnected = false;
  let databaseError: string | undefined;
  let databaseResponseTime: number | undefined;
  try {
    const start = performance.now();
    databaseConnected = await repository.checkDatabaseConnection();
    databaseResponseTime = Math.round(performance.now() - start);
  } catch (error) {
    databaseError =
      error instanceof Error ? error.message : "Unknown database error";
  }

  let redisConnected = false;
  let redisError: string | undefined;
  let redisResponseTime: number | undefined;
  try {
    const start = performance.now();
    redisConnected = await repository.checkRedisConnection();
    redisResponseTime = Math.round(performance.now() - start);
  } catch (error) {
    redisError = error instanceof Error ? error.message : "Unknown Redis error";
  }

  const missing = [
    "DATABASE_URL",
    "REDIS_URL",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
  ].filter((name) => !process.env[name]);
  let applied = false;
  let pending = 0;
  let migrationsError: string | undefined;
  try {
    applied = await repository.areMigrationsApplied();
    pending = await repository.getPendingMigrationsCount();
  } catch (error) {
    applied = false;
    const message =
      error instanceof Error ? error.message : "Unknown migrations error";
    migrationsError =
      message.includes("_prisma_migrations") &&
      message.includes("does not exist")
        ? "Migrations not yet applied. Run: npm run db:migrate"
        : message;
  }

  const storage = await storageService.check();
  return {
    database: {
      connected: databaseConnected,
      error: databaseError,
      message: databaseConnected ? "Connected" : "Disconnected",
      responseTimeMs: databaseResponseTime,
    },
    redis: {
      connected: redisConnected,
      error: redisError,
      message: redisConnected ? "Connected" : "Disconnected",
      responseTimeMs: redisResponseTime,
    },
    environment: { valid: missing.length === 0, missing },
    migrations: {
      applied,
      pending,
      error: migrationsError,
      message: applied
        ? "All migrations applied"
        : `${pending} pending migrations`,
    },
    storage,
    coreServicesHealthy:
      databaseConnected &&
      redisConnected &&
      missing.length === 0 &&
      applied &&
      storage.healthy,
  };
}
