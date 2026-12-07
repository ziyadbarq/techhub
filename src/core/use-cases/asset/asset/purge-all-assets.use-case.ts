/**
 * PurgeAllAssets Use Case
 *
 * Wipes the asset inventory before a fresh import: every asset (soft-deleted
 * ones too), with its assignments, warranties, maintenance, reservations,
 * disposals and links, is permanently deleted in one transaction.
 *
 * The normal delete only hides an asset and refuses assigned ones, so the
 * old rows keep their asset tags and serial numbers and a re-import of the
 * same devices collides with them. This removes them for good. No undo.
 */

import { injectable, inject } from "inversify";
import { DI_TOKENS } from "@/di/types";
import type {
  IAssetRepository,
  PurgeAllAssetsResult,
} from "@/core/repositories/asset.repository.interface";
import type { ILoggerService } from "@/core/services/logger.service.interface";

@injectable()
export class PurgeAllAssetsUseCase {
  constructor(
    @inject(DI_TOKENS.IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
  ) {}

  async execute(input: { requestedBy: string }): Promise<PurgeAllAssetsResult> {
    this.logger.warn("Purging all assets", { requestedBy: input.requestedBy });
    const result = await this.assetRepository.purgeAll();
    this.logger.warn("All assets purged", {
      requestedBy: input.requestedBy,
      ...result,
    });
    return result;
  }
}
