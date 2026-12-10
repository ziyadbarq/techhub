/**
 * Entity Configurations for Universal Data Importer
 *
 * Aggregates domain-grouped entity import configurations and exposes
 * lookup/filtering helpers.
 */

import type {
  EntityConfig,
  EntityFieldConfig,
} from "@/lib/data-import/entity-config.types";
import { UNIVERSAL_ASSETS_CONFIG } from "@/interface-adapters/data-import/universal-assets/config";
import { FOUNDATION_ENTITY_CONFIGS } from "./configs/foundation.configs";
import { ASSET_INVENTORY_ENTITY_CONFIGS } from "./configs/asset-inventory.configs";
import { CMDB_ENTITY_CONFIGS } from "./configs/cmdb.configs";
import { CONTRACTS_SERVICES_ENTITY_CONFIGS } from "./configs/contracts-services.configs";
import { LICENSES_ENTITY_CONFIGS } from "./configs/licenses.configs";

/**
 * Complete entity configurations registry
 */
export const ENTITY_CONFIGS: Record<string, EntityConfig> = {
  ...ASSET_INVENTORY_ENTITY_CONFIGS,
  ...FOUNDATION_ENTITY_CONFIGS,
  ...CMDB_ENTITY_CONFIGS,
  ...CONTRACTS_SERVICES_ENTITY_CONFIGS,
  ...LICENSES_ENTITY_CONFIGS,
  UNIVERSAL_ASSETS: UNIVERSAL_ASSETS_CONFIG,
};

/**
 * Get entity configuration by key
 */
export function getEntityConfig(key: string): EntityConfig | undefined {
  return ENTITY_CONFIGS[key];
}

/**
 * Get all entity configurations
 */
export function getAllEntityConfigs(): EntityConfig[] {
  return Object.values(ENTITY_CONFIGS);
}

/**
 * Get importable entities for a user based on permissions
 */
export function getImportableEntities(
  userPermissions: string[],
): EntityConfig[] {
  return getAllEntityConfigs().filter((config) =>
    userPermissions.includes(config.permission),
  );
}

/**
 * Get entity configurations by category
 */
export function getEntitiesByCategory(category: string): EntityConfig[] {
  return getAllEntityConfigs().filter((config) => config.category === category);
}

/**
 * Get required fields for an entity
 */
export function getRequiredFields(entityKey: string): EntityFieldConfig[] {
  const config = getEntityConfig(entityKey);
  return config ? config.fields.filter((f) => f.required) : [];
}

/**
 * Get optional fields for an entity
 */
export function getOptionalFields(entityKey: string): EntityFieldConfig[] {
  const config = getEntityConfig(entityKey);
  return config ? config.fields.filter((f) => !f.required) : [];
}

/**
 * Get lookup fields for an entity
 */
export function getLookupFields(entityKey: string): EntityFieldConfig[] {
  const config = getEntityConfig(entityKey);
  return config ? config.fields.filter((f) => f.type === "lookup") : [];
}
