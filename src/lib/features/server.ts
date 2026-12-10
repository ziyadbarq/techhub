/**
 * Feature Flag Server Utilities
 * Server-side utilities for checking and enforcing feature flags
 * Includes Redis caching for performance
 */

import { redirect } from "next/navigation";
import { logger } from "@/lib/logger";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { IFeatureFlagRepository } from "@/core/repositories/feature-flag.repository.interface";
import { getRedis, isRedisReady } from "@/lib/redis";
import type { FeatureFlagKey } from "./feature-flag-keys";

const moduleLogger = logger.scope("FeatureFlags");

// Cache TTL: 5 minutes (300 seconds)
const CACHE_TTL = 300;
const CACHE_PREFIX = "feature:";

/**
 * Get cached feature flag state or fetch from database
 */
async function getCachedFeatureState(featureName: string): Promise<boolean> {
  const upperName = featureName.toUpperCase();
  const cacheKey = `${CACHE_PREFIX}${upperName}`;

  try {
    const redis = await getRedis();

    // If Redis is still connecting (e.g. during worker startup), fall back to DB without logging a cache error
    if (!isRedisReady(redis)) {
      const container = getContainer();
      const repo = container.get<IFeatureFlagRepository>(
        DI_TOKENS.IFeatureFlagRepository,
      );
      return await repo.isFeatureEnabled(upperName);
    }

    // Try to get from cache
    const cached = await redis.get(cacheKey);
    if (cached !== null) {
      return cached === "1";
    }

    // Not in cache, fetch from database
    const container = getContainer();
    const repo = container.get<IFeatureFlagRepository>(
      DI_TOKENS.IFeatureFlagRepository,
    );
    const isEnabled = await repo.isFeatureEnabled(upperName);

    // Cache the result
    await redis.setex(cacheKey, CACHE_TTL, isEnabled ? "1" : "0");

    return isEnabled;
  } catch (error) {
    // Redis error - fall back to database
    moduleLogger.error(
      "handler",
      `Feature flag cache error for ${featureName}:`,
      error,
    );
    const container = getContainer();
    const repo = container.get<IFeatureFlagRepository>(
      DI_TOKENS.IFeatureFlagRepository,
    );
    return await repo.isFeatureEnabled(upperName);
  }
}

/**
 * Invalidate cached feature flag state
 * Call this after toggling a feature flag
 *
 * @param featureName - Type-safe feature flag key
 */
export async function invalidateFeatureCache(
  featureName: FeatureFlagKey,
): Promise<void> {
  const upperName = featureName.toUpperCase();
  const cacheKey = `${CACHE_PREFIX}${upperName}`;

  try {
    const redis = await getRedis();
    await redis.del(cacheKey);
  } catch (error) {
    moduleLogger.error(
      "invalidateFeatureCache",
      `Failed to invalidate feature cache for ${featureName}`,
      error,
    );
  }
}

/**
 * Check if a feature is enabled
 *
 * @param featureName - Type-safe feature flag key from FEATURE_FLAGS constant
 *
 * @example
 * ```typescript
 * import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
 *
 * // ✅ Type-safe usage
 * const enabled = await isFeatureEnabled(FEATURE_FLAGS.LICENSE_MANAGEMENT);
 *
 * // ❌ TypeScript error - typo caught at compile time
 * const enabled = await isFeatureEnabled("LICENCES");
 * ```
 */
export async function isFeatureEnabled(
  featureName: FeatureFlagKey,
): Promise<boolean> {
  return await getCachedFeatureState(featureName);
}

/**
 * Check if maintenance mode is enabled
 */
export async function isMaintenanceModeEnabled(): Promise<boolean> {
  // Check maintenance mode flag
  return await getCachedFeatureState("MAINTENANCE_MODE");
}

/**
 * Require a feature to be enabled
 * Redirects to /feature-disabled if not enabled
 *
 * Use this in server components and API routes to enforce feature flags
 *
 * @param featureName - Type-safe feature flag key from FEATURE_FLAGS constant
 *
 * @example
 * ```typescript
 * import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
 *
 * export default async function ContractsPage() {
 *   await requireFeature(FEATURE_FLAGS.CONTRACT_MANAGEMENT);
 *   // ... rest of component
 * }
 * ```
 */
export async function requireFeature(
  featureName: FeatureFlagKey,
): Promise<void> {
  // Check maintenance mode first (blocks everyone)
  if (await isMaintenanceModeEnabled()) {
    redirect("/maintenance");
  }

  // Check if feature is enabled
  const enabled = await isFeatureEnabled(featureName);
  if (!enabled) {
    redirect(`/feature-disabled?feature=${featureName.toUpperCase()}`);
  }
}

/**
 * Get all enabled features (for navigation filtering)
 * Uses Redis cache to avoid full-table scans on every poll
 */
export async function getEnabledFeatures(): Promise<Set<string>> {
  const cacheKey = `${CACHE_PREFIX}all_enabled`;

  try {
    const redis = await getRedis();

    // Redis not ready yet (or down): read from the database without logging a cache error
    if (!isRedisReady(redis)) {
      const container = getContainer();
      const repo = container.get<IFeatureFlagRepository>(
        DI_TOKENS.IFeatureFlagRepository,
      );
      return await repo.getEnabledFeatureNames();
    }

    // Try to get from cache
    const cached = await redis.get(cacheKey);
    if (cached) {
      try {
        const features = JSON.parse(cached) as string[];
        return new Set(features);
      } catch {
        // Invalid JSON, fall through to fetch
      }
    }

    // Not in cache, fetch from database
    const container = getContainer();
    const repo = container.get<IFeatureFlagRepository>(
      DI_TOKENS.IFeatureFlagRepository,
    );
    const features = await repo.getEnabledFeatureNames();

    // Cache the result as JSON array
    await redis.setex(cacheKey, CACHE_TTL, JSON.stringify([...features]));

    return features;
  } catch (error) {
    // Redis error - fall back to database
    moduleLogger.error("handler", "Feature flags cache error:", error);
    const container = getContainer();
    const repo = container.get<IFeatureFlagRepository>(
      DI_TOKENS.IFeatureFlagRepository,
    );
    return await repo.getEnabledFeatureNames();
  }
}

/**
 * Invalidate all enabled features cache
 * Call this when toggling any feature flag
 */
export async function invalidateAllFeaturesCache(): Promise<void> {
  const cacheKey = `${CACHE_PREFIX}all_enabled`;

  try {
    const redis = await getRedis();
    await redis.del(cacheKey);
  } catch (error) {
    moduleLogger.error(
      "handler",
      "Failed to invalidate all features cache:",
      error,
    );
  }
}
