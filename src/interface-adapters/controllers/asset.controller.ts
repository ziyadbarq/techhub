/**
 * Asset Controller
 */

"use server";

import { revalidatePath } from "next/cache";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { ActionResponse } from "./types";
import { handleControllerError } from "./error-handler";
import {
  CreateAssetSchema,
  UpdateAssetSchema,
  AssetSearchSchema,
  type CreateAssetDTO,
  type UpdateAssetDTO,
  type AssetSearchDTO,
} from "../dtos/generated/asset.dto";
import { presentAsset, type AssetDTO } from "../presenters/asset.presenter";
import type {
  CreateAssetUseCase,
  ListAssetsUseCase,
  ListAssetsPaginatedUseCase,
  UpdateAssetUseCase,
  DeleteAssetWithConfirmationUseCase,
  GetAssetStatisticsUseCase,
  BulkDeleteAssetsUseCase,
  BulkUpdateAssetStatusUseCase,
  GetAssetsNearingEolReportUseCase,
  GetAssetValueByCategoryReportUseCase,
  GetAssetsByDepartmentReportUseCase,
  GetUnassignedAssetsReportUseCase,
} from "@/core/use-cases/asset/asset";
import type { CreateAssetAssignmentUseCase } from "@/core/use-cases/asset/asset-assignment/create-asset-assignment.use-case";
import type { AssetStatistics } from "@/core/repositories/asset.repository.interface";
import type { AssetEolStatus } from "@/core/use-cases/asset/asset/get-assets-nearing-eol-report.use-case";
import type { AssetCategoryValueReportItem } from "@/core/use-cases/asset/asset/get-asset-value-by-category-report.use-case";
import type { AssetsByDepartmentReportItem } from "@/core/use-cases/asset/asset/get-assets-by-department-report.use-case";
import type { ILoggerService } from "@/core/services";
import type { PurgeAllAssetsUseCase } from "@/core/use-cases/asset/asset/purge-all-assets.use-case";
import type { PurgeAllAssetsResult } from "@/core/repositories/asset.repository.interface";
import { isFeatureEnabled } from "@/lib/features/server";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { getCurrentUserId } from "@/lib/auth/session";
import type { IAssetRepository } from "@/core/repositories/asset.repository.interface";
import type { IAssetAssignmentRepository } from "@/core/repositories/asset-assignment.repository.interface";
import type { IIntuneDeviceRepository } from "@/core/repositories/intune-device.repository.interface";
import type { IPersonRepository } from "@/core/repositories/person.repository.interface";
import type { Asset } from "@/core/domain/entities/asset.entity";
import type { ListAssetCategoriesUseCase } from "@/core/use-cases/asset/asset-category";
import type { ListAssetModelsUseCase } from "@/core/use-cases/asset/asset-model";
import type { ListVendorsUseCase } from "@/core/use-cases/foundation/vendor";
import type { ListStockLocationsUseCase } from "@/core/use-cases/inventory/stock-location";
import type { ListLifecycleStatesUseCase } from "@/core/use-cases/foundation/lifecycle-state";
import type { ListOrganizationUnitsUseCase } from "@/core/use-cases/foundation/organization-unit";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { OWNING_COMPANY_UNIT_TYPE } from "@/core/domain/value-objects/foundation-enums";
import { getSession } from "@/lib/auth/session";

/**
 * Resolve current user's linked person ID
 * Returns null if user is not linked to a person (movements will be skipped)
 */
async function resolveCurrentPersonId(
  container: ReturnType<typeof getContainer>,
): Promise<string | null> {
  const { user } = await getSession();
  if (!user) {
    return null;
  }

  const personRepository = container.get<IPersonRepository>(
    DI_TOKENS.IPersonRepository,
  );

  // Prefer explicit user linkage, fallback to email match for existing records
  const person =
    (await personRepository.findByUserId(user.id)) ||
    (user.email ? await personRepository.findByEmail(user.email) : null);

  return person?.id ?? null;
}

/**
 * Enrich assets with related entity display data
 */
async function enrichAssets(assets: Asset[]): Promise<AssetDTO[]> {
  if (assets.length === 0) {
    return [];
  }

  const container = getContainer();

  // Collect unique IDs
  const categoryIds = [...new Set(assets.map((a) => a.assetCategoryId))];
  const modelIds = [
    ...new Set(
      assets
        .map((a) => a.assetModelId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const vendorIds = [
    ...new Set(
      assets.map((a) => a.vendorId).filter((id): id is string => id !== null),
    ),
  ];
  const stockLocationIds = [
    ...new Set(
      assets
        .map((a) => a.currentStockLocationId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const lifecycleStateIds = [
    ...new Set(
      assets
        .map((a) => a.lifecycleStateId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const owningOrgUnitIds = [
    ...new Set(
      assets
        .map((a) => a.owningOrgUnitId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const assetIds = assets.map((asset) => asset.id);

  const isActiveAssignment = (assignment: { endDate: Date | null }) =>
    assignment.endDate === null || assignment.endDate >= new Date();

  const isDeviceLikeAsset = (categoryName: string | null): boolean => {
    if (!categoryName) return false;
    return [
      "device",
      "laptop",
      "desktop",
      "workstation",
      "server",
      "mobile",
      "phone",
      "tablet",
    ].some((keyword) => categoryName.toLowerCase().includes(keyword));
  };

  const getAttributeString = (
    attributes: Record<string, unknown> | null,
    keys: string[],
  ): string | null => {
    if (!attributes) return null;

    for (const key of keys) {
      const value = attributes[key];
      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
      }
    }

    return null;
  };

  // Fetch related entities in parallel
  const [
    categoriesMap,
    modelsMap,
    vendorsMap,
    stockLocationsMap,
    lifecycleStatesMap,
    owningCompaniesMap,
    assignmentInfoMap,
    intuneDeviceMap,
  ] = await Promise.all([
    (async () => {
      const useCase = container.get<ListAssetCategoriesUseCase>(
        DI_TOKENS.ListAssetCategoriesUseCase,
      );
      const categories = await useCase.execute();

      return new Map(
        categories
          .filter((c) => categoryIds.includes(c.id))
          .map((c) => [c.id, c.name]),
      );
    })(),
    (async () => {
      if (modelIds.length === 0) return new Map();

      const useCase = container.get<ListAssetModelsUseCase>(
        DI_TOKENS.ListAssetModelsUseCase,
      );
      const models = await useCase.execute();

      return new Map(
        models
          .filter((m) => modelIds.includes(m.id))
          .map((m) => [m.id, m.name]),
      );
    })(),
    (async () => {
      if (vendorIds.length === 0) return new Map();

      const useCase = container.get<ListVendorsUseCase>(
        DI_TOKENS.ListVendorsUseCase,
      );
      const vendors = await useCase.execute();

      return new Map(
        vendors
          .filter((v) => vendorIds.includes(v.id))
          .map((v) => [v.id, v.name]),
      );
    })(),
    (async () => {
      if (stockLocationIds.length === 0) return new Map();

      const useCase = container.get<ListStockLocationsUseCase>(
        DI_TOKENS.ListStockLocationsUseCase,
      );
      const locations = await useCase.execute();

      return new Map(
        locations
          .filter((l) => stockLocationIds.includes(l.id))
          .map((l) => [l.id, l.name]),
      );
    })(),
    (async () => {
      if (lifecycleStateIds.length === 0) return new Map();

      const useCase = container.get<ListLifecycleStatesUseCase>(
        DI_TOKENS.ListLifecycleStatesUseCase,
      );
      const states = await useCase.execute();

      return new Map(
        states
          .filter((s) => lifecycleStateIds.includes(s.id))
          .map((s) => [s.id, s.name]),
      );
    })(),
    (async () => {
      if (owningOrgUnitIds.length === 0) return new Map<string, string>();

      const useCase = container.get<ListOrganizationUnitsUseCase>(
        DI_TOKENS.ListOrganizationUnitsUseCase,
      );
      const orgUnits = await useCase.execute();

      return new Map(
        orgUnits
          .filter((unit) => owningOrgUnitIds.includes(unit.id))
          .map((unit) => [unit.id, unit.name]),
      );
    })(),
    (async () => {
      const assignmentRepository = container.get<IAssetAssignmentRepository>(
        DI_TOKENS.IAssetAssignmentRepository,
      );
      const personRepository = container.get<IPersonRepository>(
        DI_TOKENS.IPersonRepository,
      );

      const activeAssignments = (await assignmentRepository.findAll())
        .filter(
          (assignment) =>
            assetIds.includes(assignment.assetId) &&
            assignment.assigneeType === "PERSON" &&
            isActiveAssignment(assignment),
        )
        .sort((a, b) => {
          if (a.isPrimary !== b.isPrimary) {
            return a.isPrimary ? -1 : 1;
          }
          return b.startDate.getTime() - a.startDate.getTime();
        });

      const personIds = [
        ...new Set(
          activeAssignments.map((assignment) => assignment.assigneeId),
        ),
      ];
      const persons = await Promise.all(
        personIds.map((personId) => personRepository.findById(personId)),
      );
      const personsMap = new Map(
        persons
          .filter((person): person is NonNullable<typeof person> => !!person)
          .map((person) => [person.id, person]),
      );

      const map = new Map<
        string,
        { assignedUserName: string | null; assignedUserEmail: string | null }
      >();

      for (const assignment of activeAssignments) {
        if (map.has(assignment.assetId)) continue;

        const person = personsMap.get(assignment.assigneeId);
        map.set(assignment.assetId, {
          assignedUserName: person?.fullName ?? null,
          assignedUserEmail: person?.email ?? null,
        });
      }

      return map;
    })(),
    (async () => {
      if (!container.isBound(DI_TOKENS.IIntuneDeviceRepository)) {
        return new Map();
      }

      const intuneRepository = container.get<IIntuneDeviceRepository>(
        DI_TOKENS.IIntuneDeviceRepository,
      );
      const devices = await intuneRepository.findAll({
        isActive: true,
        isLinkedToAsset: true,
      });

      return new Map(
        devices
          .filter(
            (device) =>
              device.linkedAssetId !== null &&
              assetIds.includes(device.linkedAssetId),
          )
          .map((device) => [device.linkedAssetId!, device]),
      );
    })(),
  ]);

  // Present assets with enrichment data
  return assets.map((asset) => {
    const categoryName = categoriesMap.get(asset.assetCategoryId) || null;
    const modelName = asset.assetModelId
      ? modelsMap.get(asset.assetModelId) || null
      : null;
    const vendorName = asset.vendorId
      ? vendorsMap.get(asset.vendorId) || null
      : null;
    const stockLocationName = asset.currentStockLocationId
      ? stockLocationsMap.get(asset.currentStockLocationId) || null
      : null;
    const lifecycleStateName = asset.lifecycleStateId
      ? lifecycleStatesMap.get(asset.lifecycleStateId) || null
      : null;
    const owningCompanyName = asset.owningOrgUnitId
      ? owningCompaniesMap.get(asset.owningOrgUnitId) || null
      : null;
    const assignmentInfo = assignmentInfoMap.get(asset.id);
    const intuneDevice = intuneDeviceMap.get(asset.id);
    const hostName =
      intuneDevice?.deviceName ??
      (isDeviceLikeAsset(categoryName)
        ? getAttributeString(asset.attributes, [
            "hostName",
            "hostname",
            "host_name",
            "deviceName",
            "device_name",
            "computerName",
            "computer_name",
          ])
        : null);

    return presentAsset(asset, {
      categoryName,
      modelName,
      vendorName,
      stockLocationName,
      lifecycleStateName,
      assignedUserName:
        assignmentInfo?.assignedUserName ?? intuneDevice?.userDisplayName,
      assignedUserEmail:
        assignmentInfo?.assignedUserEmail ?? intuneDevice?.userPrincipalName,
      hostName,
      owningCompanyName,
    });
  });
}

export async function createAssetAction(
  data: CreateAssetDTO,
): Promise<ActionResponse<AssetDTO>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_CREATE);

    const validated = CreateAssetSchema.parse(data);

    const container = getContainer();
    const useCase = container.get<CreateAssetUseCase>(
      DI_TOKENS.CreateAssetUseCase,
    );

    // Resolve current user's person ID for movement tracking
    const performedById = await resolveCurrentPersonId(container);

    const asset = await useCase.execute({
      assetTag: validated.assetTag,
      assetCategoryId: validated.assetCategoryId,
      assetModelId: validated.assetModelId ?? undefined,
      vendorId: validated.vendorId ?? undefined,
      contractId: validated.contractId ?? undefined,
      lifecycleStateId: validated.lifecycleStateId ?? undefined,
      serialNumber: validated.serialNumber ?? undefined,
      purchaseDate: validated.purchaseDate ?? undefined,
      purchaseCost: validated.purchaseCost ?? undefined,
      currency: validated.currency ?? undefined,
      depreciationModel: validated.depreciationModel ?? undefined,
      depreciationStart: validated.depreciationStart ?? undefined,
      depreciationEnd: validated.depreciationEnd ?? undefined,
      currentStockLocationId: validated.currentStockLocationId ?? undefined,
      attributes: validated.attributes ?? undefined,
      note: validated.note ?? undefined,
      performedById: performedById ?? undefined,
    });

    revalidatePath("/assets");
    revalidatePath("/stock-movements");

    return {
      success: true,
      data: presentAsset(asset),
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "createAssetAction" },
      "Failed to create asset",
    );
  }
}

export async function listAssetsAction(
  searchOptions?: AssetSearchDTO,
): Promise<ActionResponse<AssetDTO[]>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const validated = searchOptions
      ? AssetSearchSchema.parse(searchOptions)
      : undefined;

    const container = getContainer();
    const useCase = container.get<ListAssetsUseCase>(
      DI_TOKENS.ListAssetsUseCase,
    );

    const assets = await useCase.execute(validated);

    // Enrich with related entity names
    const enrichedAssets = await enrichAssets(assets);

    return {
      success: true,
      data: enrichedAssets,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "listAssetsAction" },
      "Failed to list assets",
    );
  }
}

export interface AssetEolReportItemDTO {
  assetTag: string;
  categoryName: string | null;
  purchaseDate: string | null;
  depreciationEnd: string | null;
  daysUntilEOL: number;
  status: AssetEolStatus;
}

export async function getAssetsNearingEolReportAction(): Promise<
  ActionResponse<AssetEolReportItemDTO[]>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();
    const useCase = container.get<GetAssetsNearingEolReportUseCase>(
      DI_TOKENS.GetAssetsNearingEolReportUseCase,
    );

    const items = await useCase.execute();

    return {
      success: true,
      data: items.map((item) => ({
        ...item,
        categoryName: item.categoryName ?? "Unknown",
        purchaseDate: item.purchaseDate?.toISOString() ?? null,
        depreciationEnd: item.depreciationEnd?.toISOString() ?? null,
      })),
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetsNearingEolReportAction" },
      "Failed to load assets nearing end of life",
    );
  }
}

export async function getAssetValueByCategoryReportAction(): Promise<
  ActionResponse<AssetCategoryValueReportItem[]>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();
    const useCase = container.get<GetAssetValueByCategoryReportUseCase>(
      DI_TOKENS.GetAssetValueByCategoryReportUseCase,
    );

    const items = await useCase.execute();

    return {
      success: true,
      data: items,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetValueByCategoryReportAction" },
      "Failed to load asset value by category",
    );
  }
}

export async function getAssetsByDepartmentReportAction(): Promise<
  ActionResponse<AssetsByDepartmentReportItem[]>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();
    const useCase = container.get<GetAssetsByDepartmentReportUseCase>(
      DI_TOKENS.GetAssetsByDepartmentReportUseCase,
    );

    const items = await useCase.execute();

    return {
      success: true,
      data: items,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetsByDepartmentReportAction" },
      "Failed to load assets by department",
    );
  }
}

export interface UnassignedAssetReportItemDTO {
  assetTag: string;
  categoryName: string;
  stockLocationName: string;
  purchaseDate: string | null;
  daysInStock: number;
}

export async function getUnassignedAssetsReportAction(): Promise<
  ActionResponse<UnassignedAssetReportItemDTO[]>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();
    const useCase = container.get<GetUnassignedAssetsReportUseCase>(
      DI_TOKENS.GetUnassignedAssetsReportUseCase,
    );

    const items = await useCase.execute();

    return {
      success: true,
      data: items.map((item) => ({
        ...item,
        purchaseDate: item.purchaseDate?.toISOString() ?? null,
      })),
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getUnassignedAssetsReportAction" },
      "Failed to load unassigned assets",
    );
  }
}

export async function getAssetAction(
  assetTag: string,
): Promise<ActionResponse<AssetDTO>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();
    const repository = container.get<IAssetRepository>(
      DI_TOKENS.IAssetRepository,
    );

    const asset = await repository.findByAssetTag(assetTag);

    if (!asset) {
      return {
        success: false,
        error: "Asset not found",
      };
    }

    // Enrich with related entity names
    const [enrichedAsset] = await enrichAssets([asset]);

    return {
      success: true,
      data: enrichedAsset,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetAction", assetTag },
      "Failed to get asset",
    );
  }
}

export async function updateAssetAction(
  assetTag: string,
  data: UpdateAssetDTO,
): Promise<ActionResponse<AssetDTO>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_UPDATE);

    const validated = UpdateAssetSchema.parse(data);

    const container = getContainer();
    const repository = container.get<IAssetRepository>(
      DI_TOKENS.IAssetRepository,
    );

    // Find asset by assetTag to get the ID
    const existingAsset = await repository.findByAssetTag(assetTag);
    if (!existingAsset) {
      return {
        success: false,
        error: "Asset not found",
      };
    }

    const useCase = container.get<UpdateAssetUseCase>(
      DI_TOKENS.UpdateAssetUseCase,
    );

    // Resolve current user's person ID for movement tracking
    const performedById = await resolveCurrentPersonId(container);

    const asset = await useCase.execute({
      id: existingAsset.id,
      assetTag: validated.assetTag,
      assetModelId: validated.assetModelId,
      vendorId: validated.vendorId,
      contractId: validated.contractId,
      lifecycleStateId: validated.lifecycleStateId,
      serialNumber: validated.serialNumber,
      purchaseDate: validated.purchaseDate,
      purchaseCost: validated.purchaseCost,
      currency: validated.currency,
      depreciationModel: validated.depreciationModel,
      depreciationStart: validated.depreciationStart,
      depreciationEnd: validated.depreciationEnd,
      currentStockLocationId: validated.currentStockLocationId,
      attributes: validated.attributes,
      note: validated.note,
      performedById: performedById ?? undefined,
    });

    revalidatePath("/assets");
    revalidatePath(`/assets/${assetTag}`);
    revalidatePath("/stock-movements");
    // Also revalidate the new asset tag if it changed
    if (asset.assetTag !== assetTag) {
      revalidatePath(`/assets/${asset.assetTag}`);
    }

    return {
      success: true,
      data: presentAsset(asset),
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "updateAssetAction", assetTag },
      "Failed to update asset",
    );
  }
}

export async function deleteAssetAction(
  assetTag: string,
): Promise<ActionResponse<void>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_DELETE);

    const container = getContainer();
    const repository = container.get<IAssetRepository>(
      DI_TOKENS.IAssetRepository,
    );

    // Find asset by assetTag to get the ID
    const existingAsset = await repository.findByAssetTag(assetTag);
    if (!existingAsset) {
      return {
        success: false,
        error: "Asset not found",
      };
    }

    const useCase = container.get<DeleteAssetWithConfirmationUseCase>(
      DI_TOKENS.DeleteAssetWithConfirmationUseCase,
    );

    const confirmation = await useCase.execute({ id: existingAsset.id });
    if (!confirmation.canDelete) {
      return {
        success: false,
        error: `Cannot delete asset "${assetTag}". ${confirmation.blockers.join(" ")}`,
      };
    }

    await useCase.executeSoftDelete(existingAsset.id);

    revalidatePath("/assets");
    revalidatePath("/asset-categories");

    return {
      success: true,
      data: undefined,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "deleteAssetAction", assetTag },
      "Failed to delete asset",
    );
  }
}

/**
 * Bulk create assets from CSV import
 */
export async function bulkCreateAssetsAction(
  assetsData: Array<CreateAssetDTO & { ownerPersonId?: string | null }>,
): Promise<
  ActionResponse<{
    successCount: number;
    failureCount: number;
    assignmentCount: number;
    failures: Array<{ index: number; assetTag: string; error: string }>;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_CREATE);

    const container = getContainer();
    const logger = container.get<ILoggerService>(DI_TOKENS.ILoggerService);
    const useCase = container.get<CreateAssetUseCase>(
      DI_TOKENS.CreateAssetUseCase,
    );
    // Resolved lazily so we only touch the AssetAssignment repo when the
    // sheet actually contained an owner column.
    let assignmentUseCase: CreateAssetAssignmentUseCase | null = null;
    const getAssignmentUseCase = (): CreateAssetAssignmentUseCase => {
      if (!assignmentUseCase) {
        assignmentUseCase = container.get<CreateAssetAssignmentUseCase>(
          DI_TOKENS.CreateAssetAssignmentUseCase,
        );
      }
      return assignmentUseCase;
    };

    const log = logger.child({
      controller: "asset.bulkCreate",
      rows: assetsData.length,
    });
    log.info("Bulk asset import started");

    const performedById = await resolveCurrentPersonId(container);

    const results = {
      successCount: 0,
      failureCount: 0,
      assignmentCount: 0,
      failures: [] as Array<{ index: number; assetTag: string; error: string }>,
    };

    // Process assets sequentially to avoid overwhelming the database
    for (let i = 0; i < assetsData.length; i++) {
      const assetData = assetsData[i];
      // Extract the extra owner field before Zod parse — the generated
      // CreateAssetSchema has no `ownerPersonId` and .parse() strips it.
      const ownerPersonId = assetData.ownerPersonId ?? null;
      try {
        const validated = CreateAssetSchema.parse(assetData);

        const createdAsset = await useCase.execute({
          assetTag: validated.assetTag,
          assetCategoryId: validated.assetCategoryId,
          assetModelId: validated.assetModelId ?? undefined,
          vendorId: validated.vendorId ?? undefined,
          contractId: validated.contractId ?? undefined,
          lifecycleStateId: validated.lifecycleStateId ?? undefined,
          serialNumber: validated.serialNumber ?? undefined,
          purchaseDate: validated.purchaseDate ?? undefined,
          purchaseCost: validated.purchaseCost ?? undefined,
          currency: validated.currency ?? undefined,
          depreciationModel: validated.depreciationModel ?? undefined,
          depreciationStart: validated.depreciationStart ?? undefined,
          depreciationEnd: validated.depreciationEnd ?? undefined,
          currentStockLocationId: validated.currentStockLocationId ?? undefined,
          attributes: validated.attributes ?? undefined,
          note: validated.note ?? undefined,
          performedById: performedById ?? undefined,
        });

        results.successCount++;

        if (ownerPersonId) {
          try {
            await getAssignmentUseCase().execute({
              assetId: createdAsset.id,
              assigneeType: "PERSON",
              assigneeId: ownerPersonId,
              startDate: new Date(),
              isPrimary: true,
            });
            results.assignmentCount++;
          } catch (assignErr) {
            // Asset already created — surface the assignment problem as
            // a soft failure so the row shows in the import summary.
            results.failures.push({
              index: i,
              assetTag: createdAsset.assetTag,
              error:
                "Asset created, but owner assignment failed: " +
                (assignErr instanceof Error
                  ? assignErr.message
                  : "Unknown error"),
            });
          }
        }
      } catch (error) {
        results.failureCount++;
        results.failures.push({
          index: i,
          assetTag: assetData.assetTag || "Unknown",
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    revalidatePath("/assets");

    log.info("Bulk asset import completed", {
      successCount: results.successCount,
      failureCount: results.failureCount,
      sampleFailure: results.failures[0],
    });

    return {
      success: true,
      data: results,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "bulkCreateAssetsAction" },
      "Failed to bulk create assets",
    );
  }
}

/**
 * Get lookup maps for CSV import
 * Maps codes to IDs for categories, models, vendors, locations, states
 */
export async function getImportLookupMapsAction(): Promise<
  ActionResponse<{
    categoryMap: Record<string, string>;
    modelMap: Record<string, string>;
    vendorMap: Record<string, string>;
    locationMap: Record<string, string>;
    stateMap: Record<string, string>;
    owningCompanyMap: Record<string, string>;
    personEmailMap: Record<string, string>;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();

    const [categories, models, vendors, locations, states, orgUnits, persons] =
      await Promise.all([
        container
          .get<ListAssetCategoriesUseCase>(DI_TOKENS.ListAssetCategoriesUseCase)
          .execute(),
        container
          .get<ListAssetModelsUseCase>(DI_TOKENS.ListAssetModelsUseCase)
          .execute(),
        container
          .get<ListVendorsUseCase>(DI_TOKENS.ListVendorsUseCase)
          .execute(),
        container
          .get<ListStockLocationsUseCase>(DI_TOKENS.ListStockLocationsUseCase)
          .execute(),
        container
          .get<ListLifecycleStatesUseCase>(DI_TOKENS.ListLifecycleStatesUseCase)
          .execute(),
        container
          .get<ListOrganizationUnitsUseCase>(
            DI_TOKENS.ListOrganizationUnitsUseCase,
          )
          .execute(),
        container
          .get<IPersonRepository>(DI_TOKENS.IPersonRepository)
          .findActive(),
      ]);

    // Convert to code -> id maps
    const categoryMap: Record<string, string> = {};
    categories.forEach((c) => {
      categoryMap[c.code.toUpperCase()] = c.id;
    });

    const modelMap: Record<string, string> = {};
    models.forEach((m) => {
      modelMap[m.code.toUpperCase()] = m.id;
    });

    const vendorMap: Record<string, string> = {};
    vendors.forEach((v) => {
      vendorMap[v.code.toUpperCase()] = v.id;
    });

    const locationMap: Record<string, string> = {};
    locations.forEach((l) => {
      locationMap[l.code.toUpperCase()] = l.id;
    });

    const stateMap: Record<string, string> = {};
    states.forEach((s) => {
      stateMap[s.code.toUpperCase()] = s.id;
    });

    const owningCompanyMap: Record<string, string> = {};
    orgUnits
      .filter((unit) => unit.unitType === OWNING_COMPANY_UNIT_TYPE)
      .forEach((unit) => {
        owningCompanyMap[unit.code.toUpperCase()] = unit.id;
      });

    const personEmailMap: Record<string, string> = {};
    persons.forEach((p) => {
      personEmailMap[p.email.toLowerCase()] = p.id;
    });

    return {
      success: true,
      data: {
        categoryMap,
        modelMap,
        vendorMap,
        locationMap,
        stateMap,
        owningCompanyMap,
        personEmailMap,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getImportLookupMapsAction" },
      "Failed to get lookup maps",
    );
  }
}

/**
 * Code + display name lists for the import template's Reference sheet.
 * Separate from getImportLookupMapsAction, which returns code -> id for
 * resolution; here the names are what make the sheet readable.
 */
export async function getAssetTemplateReferenceAction(): Promise<
  ActionResponse<{
    owningCompanies: Array<{ code: string; name: string }>;
    categories: Array<{ code: string; name: string }>;
    stockLocations: Array<{ code: string; name: string }>;
    lifecycleStates: Array<{ code: string; name: string }>;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();

    const [categories, locations, states, orgUnits] = await Promise.all([
      container
        .get<ListAssetCategoriesUseCase>(DI_TOKENS.ListAssetCategoriesUseCase)
        .execute(),
      container
        .get<ListStockLocationsUseCase>(DI_TOKENS.ListStockLocationsUseCase)
        .execute(),
      container
        .get<ListLifecycleStatesUseCase>(DI_TOKENS.ListLifecycleStatesUseCase)
        .execute(),
      container
        .get<ListOrganizationUnitsUseCase>(
          DI_TOKENS.ListOrganizationUnitsUseCase,
        )
        .execute(),
    ]);

    return {
      success: true,
      data: {
        owningCompanies: orgUnits
          .filter((unit) => unit.unitType === OWNING_COMPANY_UNIT_TYPE)
          .map((unit) => ({ code: unit.code, name: unit.name })),
        categories: categories.map((c) => ({ code: c.code, name: c.name })),
        stockLocations: locations.map((l) => ({ code: l.code, name: l.name })),
        lifecycleStates: states.map((s) => ({ code: s.code, name: s.name })),
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetTemplateReferenceAction" },
      "Failed to get template reference data",
    );
  }
}

/**
 * Check for existing assets by serial numbers (for pre-import duplicate detection)
 * Uses serial number as the primary unique field for duplicate detection
 */
export async function checkAssetDuplicatesAction(
  serialNumbers: string[],
): Promise<
  ActionResponse<{
    duplicates: Array<{ id: string; serialNumber: string; assetTag: string }>;
    duplicateCount: number;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_CREATE);

    const container = getContainer();
    const repository = container.get<IAssetRepository>(
      DI_TOKENS.IAssetRepository,
    );

    // Filter out empty values
    const validSerialNumbers = serialNumbers.filter(
      (s) => s !== null && s !== undefined && s.trim() !== "",
    );

    if (validSerialNumbers.length === 0) {
      return {
        success: true,
        data: { duplicates: [], duplicateCount: 0 },
      };
    }

    // Batch lookup existing assets by serial numbers
    const existingAssets =
      await repository.findBySerialNumbers(validSerialNumbers);

    const duplicates = existingAssets.map((asset) => ({
      id: asset.id,
      serialNumber: asset.serialNumber || "",
      assetTag: asset.assetTag,
    }));

    return {
      success: true,
      data: {
        duplicates,
        duplicateCount: duplicates.length,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "checkAssetDuplicatesAction" },
      "Failed to check duplicates",
    );
  }
}

/**
 * Bulk upsert assets (create or update based on duplicate strategy)
 * For "overwrite" strategy: updates existing records, creates new ones
 * For "skip" strategy: skips existing records, creates new ones
 */
export async function bulkUpsertAssetsAction(
  assetsData: Record<string, unknown>[],
  strategy: "skip" | "overwrite" | "fail" | "append",
): Promise<
  ActionResponse<{
    createdCount: number;
    updatedCount: number;
    skipCount: number;
    failureCount: number;
    created?: Array<{ assetTag: string; serialNumber?: string }>;
    updated?: Array<{ assetTag: string; serialNumber?: string }>;
    skipped?: Array<{ identifier: string; reason: string }>;
    failures?: Array<{ index: number; identifier: string; error: string }>;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_CREATE);

    const container = getContainer();
    const logger = container.get<ILoggerService>(DI_TOKENS.ILoggerService);
    const repository = container.get<IAssetRepository>(
      DI_TOKENS.IAssetRepository,
    );
    const createUseCase = container.get<CreateAssetUseCase>(
      DI_TOKENS.CreateAssetUseCase,
    );
    const updateUseCase = container.get<UpdateAssetUseCase>(
      DI_TOKENS.UpdateAssetUseCase,
    );

    const log = logger.child({
      controller: "asset.bulkUpsert",
      rows: assetsData.length,
      strategy,
    });
    log.info("Bulk asset upsert started");

    const results = {
      createdCount: 0,
      updatedCount: 0,
      skipCount: 0,
      failureCount: 0,
      created: [] as Array<{ assetTag: string; serialNumber?: string }>,
      updated: [] as Array<{ assetTag: string; serialNumber?: string }>,
      skipped: [] as Array<{ identifier: string; reason: string }>,
      failures: [] as Array<{
        index: number;
        identifier: string;
        error: string;
      }>,
    };

    // Step 1: Collect serial numbers for batch lookup
    const serialNumbers = assetsData
      .map((a) => a.serialNumber as string | undefined)
      .filter((s): s is string => !!s && s.trim() !== "");

    // Step 2: Batch lookup existing assets
    const existingAssets = await repository.findBySerialNumbers(serialNumbers);
    const existingBySerial = new Map(
      existingAssets
        .filter((a) => a.serialNumber)
        .map((a) => [a.serialNumber!, a]),
    );

    // Step 3: Process each record
    for (let i = 0; i < assetsData.length; i++) {
      const assetData = assetsData[i];
      const identifier =
        (assetData.serialNumber as string) ||
        (assetData.assetTag as string) ||
        `Row ${i + 1}`;

      try {
        const validated = CreateAssetSchema.parse(assetData);
        const existingAsset = validated.serialNumber
          ? existingBySerial.get(validated.serialNumber)
          : null;

        if (existingAsset) {
          // Handle duplicate based on strategy
          switch (strategy) {
            case "skip":
              results.skipCount++;
              results.skipped.push({
                identifier,
                reason: `Serial number "${validated.serialNumber}" already exists`,
              });
              break;

            case "overwrite": {
              // Merge/patch: only update non-empty fields from import
              const updateData: Record<string, unknown> = {};
              if (validated.assetCategoryId)
                updateData.assetCategoryId = validated.assetCategoryId;
              if (validated.assetModelId)
                updateData.assetModelId = validated.assetModelId;
              if (validated.vendorId) updateData.vendorId = validated.vendorId;
              if (validated.lifecycleStateId)
                updateData.lifecycleStateId = validated.lifecycleStateId;
              if (validated.purchaseDate)
                updateData.purchaseDate = validated.purchaseDate;
              if (
                validated.purchaseCost !== undefined &&
                validated.purchaseCost !== null
              ) {
                updateData.purchaseCost = validated.purchaseCost;
              }
              if (validated.currency) updateData.currency = validated.currency;
              if (validated.currentStockLocationId) {
                updateData.currentStockLocationId =
                  validated.currentStockLocationId;
              }
              if (validated.note) updateData.note = validated.note;

              await updateUseCase.execute({
                id: existingAsset.id,
                ...updateData,
              });
              results.updatedCount++;
              results.updated.push({
                assetTag: existingAsset.assetTag,
                serialNumber: validated.serialNumber ?? undefined,
              });
              break;
            }

            case "fail":
              results.failureCount++;
              results.failures.push({
                index: i,
                identifier,
                error: `Duplicate serial number "${validated.serialNumber}" not allowed`,
              });
              break;

            case "append": {
              // Create with modified serial number
              const modifiedSerial = `${validated.serialNumber}-COPY-${Date.now()}`;
              await createUseCase.execute({
                ...validated,
                serialNumber: modifiedSerial,
              });
              results.createdCount++;
              results.created.push({
                assetTag: validated.assetTag ?? "AUTO",
                serialNumber: modifiedSerial,
              });
              break;
            }
          }
        } else {
          // No duplicate - create new record
          const created = await createUseCase.execute({
            assetTag: validated.assetTag,
            assetCategoryId: validated.assetCategoryId,
            assetModelId: validated.assetModelId ?? undefined,
            vendorId: validated.vendorId ?? undefined,
            contractId: validated.contractId ?? undefined,
            lifecycleStateId: validated.lifecycleStateId ?? undefined,
            serialNumber: validated.serialNumber ?? undefined,
            purchaseDate: validated.purchaseDate ?? undefined,
            purchaseCost: validated.purchaseCost ?? undefined,
            currency: validated.currency ?? undefined,
            currentStockLocationId:
              validated.currentStockLocationId ?? undefined,
            attributes: validated.attributes ?? undefined,
            note: validated.note ?? undefined,
          });
          results.createdCount++;
          results.created.push({
            assetTag: created.assetTag,
            serialNumber: validated.serialNumber ?? undefined,
          });
        }
      } catch (error) {
        results.failureCount++;
        results.failures.push({
          index: i,
          identifier,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    revalidatePath("/assets");

    log.info("Bulk asset upsert completed", {
      createdCount: results.createdCount,
      updatedCount: results.updatedCount,
      skipCount: results.skipCount,
      failureCount: results.failureCount,
    });

    return {
      success: true,
      data: results,
    };
  } catch (error) {
    return handleControllerError(
      error,
      {
        function: "bulkUpsertAssetsAction",
        strategy,
      },
      "Failed to bulk upsert assets",
    );
  }
}

/**
 * Paginated response type for assets list
 */
export interface PaginatedAssetsResponse {
  assets: AssetDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * List assets with server-side pagination
 */
export async function listAssetsPaginatedAction(
  searchOptions?: AssetSearchDTO,
  pagination?: { page?: number; pageSize?: number },
): Promise<ActionResponse<PaginatedAssetsResponse>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const validated = searchOptions
      ? AssetSearchSchema.parse(searchOptions)
      : undefined;

    const page = pagination?.page ?? 1;
    const pageSize = pagination?.pageSize ?? 20;
    const offset = (page - 1) * pageSize;

    const container = getContainer();
    const useCase = container.get<ListAssetsPaginatedUseCase>(
      DI_TOKENS.ListAssetsPaginatedUseCase,
    );

    const result = await useCase.execute({
      ...validated,
      limit: pageSize,
      offset,
    });

    // Enrich with related entity names
    const enrichedAssets = await enrichAssets(result.items);

    return {
      success: true,
      data: {
        assets: enrichedAssets,
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "listAssetsPaginatedAction" },
      "Failed to list assets",
    );
  }
}

/**
 * Get asset statistics for summary cards
 */
export async function getAssetStatisticsAction(
  filters?: AssetSearchDTO,
): Promise<ActionResponse<AssetStatistics>> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const validated = filters ? AssetSearchSchema.parse(filters) : undefined;

    const container = getContainer();
    const useCase = container.get<GetAssetStatisticsUseCase>(
      DI_TOKENS.GetAssetStatisticsUseCase,
    );

    const statistics = await useCase.execute(validated);

    return {
      success: true,
      data: statistics,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetStatisticsAction" },
      "Failed to get asset statistics",
    );
  }
}

/**
 * Filter options for asset filtering UI
 */
export interface AssetFilterOptions {
  categories: Array<{ value: string; label: string }>;
  lifecycleStates: Array<{ value: string; label: string }>;
  stockLocations: Array<{ value: string; label: string }>;
  vendors: Array<{ value: string; label: string }>;
  /** COMPANY-level org units an asset can be owned by. */
  owningCompanies: Array<{ value: string; label: string }>;
}

/**
 * Get filter options for the assets page
 */
export async function getAssetFilterOptionsAction(): Promise<
  ActionResponse<AssetFilterOptions>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_VIEW);

    const container = getContainer();

    const [categories, lifecycleStates, stockLocations, vendors, orgUnits] =
      await Promise.all([
        container
          .get<ListAssetCategoriesUseCase>(DI_TOKENS.ListAssetCategoriesUseCase)
          .execute(),
        container
          .get<ListLifecycleStatesUseCase>(DI_TOKENS.ListLifecycleStatesUseCase)
          .execute(),
        container
          .get<ListStockLocationsUseCase>(DI_TOKENS.ListStockLocationsUseCase)
          .execute(),
        container
          .get<ListVendorsUseCase>(DI_TOKENS.ListVendorsUseCase)
          .execute(),
        container
          .get<ListOrganizationUnitsUseCase>(
            DI_TOKENS.ListOrganizationUnitsUseCase,
          )
          .execute(),
      ]);

    return {
      success: true,
      data: {
        categories: categories.map((c) => ({ value: c.id, label: c.name })),
        lifecycleStates: lifecycleStates.map((s) => ({
          value: s.id,
          label: s.name,
        })),
        stockLocations: stockLocations.map((l) => ({
          value: l.id,
          label: l.name,
        })),
        vendors: vendors.map((v) => ({ value: v.id, label: v.name })),
        owningCompanies: orgUnits
          .filter((unit) => unit.unitType === OWNING_COMPANY_UNIT_TYPE)
          .map((unit) => ({ value: unit.id, label: unit.name })),
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getAssetFilterOptionsAction" },
      "Failed to get filter options",
    );
  }
}

/**
 * Bulk delete assets
 */
export async function bulkDeleteAssetsAction(assetIds: string[]): Promise<
  ActionResponse<{
    requestedCount: number;
    deletedCount: number;
    skippedCount: number;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_DELETE);

    if (!assetIds || assetIds.length === 0) {
      return {
        success: false,
        error: "No assets selected for deletion",
      };
    }

    if (assetIds.length > 100) {
      return {
        success: false,
        error: "Cannot delete more than 100 assets at once",
      };
    }

    const container = getContainer();
    const useCase = container.get<BulkDeleteAssetsUseCase>(
      DI_TOKENS.BulkDeleteAssetsUseCase,
    );

    const result = await useCase.execute(assetIds);

    revalidatePath("/assets");
    revalidatePath("/asset-categories");

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "bulkDeleteAssetsAction" },
      "Failed to bulk delete assets",
    );
  }
}

/**
 * Bulk update asset lifecycle status
 */
export async function bulkUpdateAssetStatusAction(
  assetIds: string[],
  lifecycleStateId: string,
): Promise<
  ActionResponse<{
    requestedCount: number;
    updatedCount: number;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.ASSETS_UPDATE);

    if (!assetIds || assetIds.length === 0) {
      return {
        success: false,
        error: "No assets selected for update",
      };
    }

    if (assetIds.length > 100) {
      return {
        success: false,
        error: "Cannot update more than 100 assets at once",
      };
    }

    if (!lifecycleStateId) {
      return {
        success: false,
        error: "Lifecycle state is required",
      };
    }

    const container = getContainer();
    const useCase = container.get<BulkUpdateAssetStatusUseCase>(
      DI_TOKENS.BulkUpdateAssetStatusUseCase,
    );

    const result = await useCase.execute(assetIds, lifecycleStateId);

    revalidatePath("/assets");

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "bulkUpdateAssetStatusAction" },
      "Failed to bulk update asset status",
    );
  }
}

/** The exact phrase {@link purgeAllAssetsAction} needs before it deletes anything. */
const PURGE_CONFIRM_PHRASE = "DELETE ALL ASSETS";

/**
 * Permanently delete every asset and the records that hang off it, to start
 * a fresh import from an empty inventory. System administrators only (asset
 * delete + database restore), and only with the confirmation phrase.
 */
export async function purgeAllAssetsAction(
  confirm: string,
): Promise<ActionResponse<PurgeAllAssetsResult & { message: string }>> {
  try {
    if (!(await isFeatureEnabled(FEATURE_FLAGS.ASSETS))) {
      return { success: false, error: "The Assets module is turned off." };
    }
    await requirePermission(PERMISSIONS.ASSETS_DELETE);
    await requirePermission(PERMISSIONS.DATABASE_RESTORE);

    if (confirm !== PURGE_CONFIRM_PHRASE) {
      return {
        success: false,
        error: `Send the phrase "${PURGE_CONFIRM_PHRASE}" to confirm. Nothing was deleted.`,
      };
    }

    const userId = (await getCurrentUserId()) ?? "unknown";
    const useCase = getContainer().get<PurgeAllAssetsUseCase>(
      DI_TOKENS.PurgeAllAssetsUseCase,
    );
    const result = await useCase.execute({ requestedBy: userId });

    revalidatePath("/assets");
    revalidatePath("/asset-categories");

    return {
      success: true,
      data: {
        ...result,
        message: `Deleted ${result.assets} assets, ${result.assignments} assignments and ${result.relatedRecords} related records.`,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "purgeAllAssetsAction" },
      "Deleting the assets failed. Nothing was deleted.",
    );
  }
}
