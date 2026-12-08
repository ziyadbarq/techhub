/**
 * BulkDeleteAssets Use Case
 * Business Logic: Soft-delete multiple assets at once
 */

import { injectable, inject } from "inversify";
import { DI_TOKENS } from "@/di/types";
import { NotFoundError } from "@/core/domain/errors/not-found.error";
import type { DeleteAssetWithConfirmationUseCase } from "./delete-asset-with-confirmation.use-case";

export interface BulkDeleteSkippedAsset {
  id: string;
  assetTag?: string;
  blockers: string[];
}

export interface BulkDeleteResult {
  requestedCount: number;
  deletedCount: number;
  skippedCount: number;
  skippedReasons: BulkDeleteSkippedAsset[];
}

@injectable()
export class BulkDeleteAssetsUseCase {
  constructor(
    @inject(DI_TOKENS.DeleteAssetWithConfirmationUseCase)
    private readonly deleteAssetUseCase: DeleteAssetWithConfirmationUseCase,
  ) {}

  async execute(ids: string[]): Promise<BulkDeleteResult> {
    if (ids.length === 0) {
      return {
        requestedCount: 0,
        deletedCount: 0,
        skippedCount: 0,
        skippedReasons: [],
      };
    }

    let deletedCount = 0;
    const skippedReasons: BulkDeleteSkippedAsset[] = [];

    for (const id of ids) {
      let confirmation;
      try {
        confirmation = await this.deleteAssetUseCase.execute({ id });
      } catch (error) {
        if (error instanceof NotFoundError) {
          skippedReasons.push({
            id,
            blockers: ["Asset not found."],
          });
          continue;
        }
        throw error;
      }

      if (!confirmation.canDelete) {
        skippedReasons.push({
          id,
          assetTag: confirmation.assetTag,
          blockers: confirmation.blockers,
        });
        continue;
      }

      await this.deleteAssetUseCase.executeSoftDelete(id);
      deletedCount += 1;
    }

    return {
      requestedCount: ids.length,
      deletedCount,
      skippedCount: ids.length - deletedCount,
      skippedReasons,
    };
  }
}
