/**
 * Search Controller
 * Server actions for global search operations
 */

"use server";

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { requireAuth } from "@/lib/auth";
import { getEnabledFeatures } from "@/lib/features/server";
import {
  FEATURE_FLAGS,
  type FeatureFlagKey,
} from "@/lib/features/feature-flag-keys";
import {
  PERMISSIONS,
  type PermissionKey,
} from "@/core/domain/value-objects/permission-key";
import type { GetUserPermissionsUseCase } from "@/core/use-cases/rbac/get-user-permissions.use-case";
import type { SearchEntityType } from "@/core/domain/entities/search/search-result.entity";
import type { ActionResponse } from "./types";
import { handleControllerError } from "./error-handler";
import {
  SearchRequestSchema,
  type SearchRequestDTO,
  type SearchResultDTO,
} from "../dtos/search.dto";
import type { GlobalSearchUseCase } from "@/core/use-cases/search/global-search";

// Maps each searchable entity type to its feature flag (checked FIRST) and view permissions (checked SECOND)
const ENTITY_ACCESS_RULES: Record<
  SearchEntityType,
  { featureFlag?: FeatureFlagKey; permissions: PermissionKey[] }
> = {
  asset: {
    featureFlag: FEATURE_FLAGS.ASSETS,
    permissions: [PERMISSIONS.ASSETS_VIEW],
  },
  person: {
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permissions: [PERMISSIONS.PERSONS_VIEW],
  },
  vendor: {
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permissions: [PERMISSIONS.VENDORS_VIEW],
  },
  "configuration-item": {
    featureFlag: FEATURE_FLAGS.CMDB,
    permissions: [PERMISSIONS.CONFIGURATION_ITEMS_VIEW],
  },
  contract: {
    featureFlag: FEATURE_FLAGS.CONTRACTS,
    permissions: [PERMISSIONS.CONTRACTS_VIEW],
  },
  "license-product": {
    featureFlag: FEATURE_FLAGS.LICENSES,
    permissions: [PERMISSIONS.LICENSE_PRODUCTS_VIEW],
  },
  service: {
    featureFlag: FEATURE_FLAGS.SERVICES,
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  "workflow-request": {
    featureFlag: FEATURE_FLAGS.WORKFLOW_ENGINE,
    permissions: [
      PERMISSIONS.WORKFLOWS_REQUESTS_VIEW,
      PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN,
    ],
  },
  "kb-article": {
    featureFlag: FEATURE_FLAGS.KNOWLEDGE_BASE,
    permissions: [PERMISSIONS.KNOWLEDGE_BASE_VIEW],
  },
  "intune-device": {
    featureFlag: FEATURE_FLAGS.INTUNE,
    permissions: [PERMISSIONS.INTUNE_DEVICES_VIEW],
  },
  location: {
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permissions: [PERMISSIONS.LOCATIONS_VIEW],
  },
  "organization-unit": {
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permissions: [PERMISSIONS.ORGANIZATION_UNITS_VIEW],
  },
};

/**
 * Global search action
 * Searches across multiple entity types based on enabled feature flags and user permissions
 */
export async function globalSearchAction(
  data: SearchRequestDTO,
): Promise<ActionResponse<SearchResultDTO[]>> {
  try {
    const { user } = await requireAuth();

    // Validate input
    const validated = SearchRequestSchema.parse(data);

    const container = getContainer();
    const getUserPermissionsUseCase = container.get<GetUserPermissionsUseCase>(
      DI_TOKENS.GetUserPermissionsUseCase,
    );

    // Resolve enabled features and user permissions in a single pass
    const [enabledFeatures, userPermissionsResult] = await Promise.all([
      getEnabledFeatures(),
      getUserPermissionsUseCase.execute({ userId: user.id }),
    ]);
    const userPermissions = new Set(userPermissionsResult.permissions);

    // Feature flag FIRST, permission SECOND
    const allowedEntityTypes = new Set<SearchEntityType>(
      (
        Object.entries(ENTITY_ACCESS_RULES) as Array<
          [
            SearchEntityType,
            { featureFlag?: FeatureFlagKey; permissions: PermissionKey[] },
          ]
        >
      )
        .filter(
          ([, rule]) =>
            (!rule.featureFlag || enabledFeatures.has(rule.featureFlag)) &&
            rule.permissions.some((p) => userPermissions.has(p)),
        )
        .map(([entityType]) => entityType),
    );

    if (allowedEntityTypes.size === 0) {
      return { success: true, data: [] };
    }

    const targetEntityTypes = validated.entityTypes
      ? validated.entityTypes.filter((entityType) =>
          allowedEntityTypes.has(entityType),
        )
      : [...allowedEntityTypes];

    if (targetEntityTypes.length === 0) {
      return { success: true, data: [] };
    }

    const targetEntityTypeSet = new Set<SearchEntityType>(targetEntityTypes);
    const canViewAllWorkflowRequests = userPermissions.has(
      PERMISSIONS.WORKFLOWS_REQUESTS_VIEW,
    );

    const useCase = container.get<GlobalSearchUseCase>(
      DI_TOKENS.GlobalSearchUseCase,
    );

    // Execute search only for permitted & requested entity types
    const results = await useCase.execute({
      query: validated.query,
      entityTypes: targetEntityTypes,
      limit: validated.limit,
      workflowRequestRequesterId: canViewAllWorkflowRequests
        ? undefined
        : user.id,
    });

    // Defense-in-depth: ensure every returned result is in the target set
    const visibleResults = results.filter((result) =>
      targetEntityTypeSet.has(result.entityType),
    );

    const dtos: SearchResultDTO[] = visibleResults.map((result) => ({
      id: result.id,
      entityType: result.entityType,
      title: result.title,
      subtitle: result.subtitle,
      metadata: result.metadata,
      url: result.url,
    }));

    return {
      success: true,
      data: dtos,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "globalSearchAction" },
      "Failed to perform search",
    );
  }
}
