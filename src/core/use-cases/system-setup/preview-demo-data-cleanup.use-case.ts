/**
 * Preview Demo Data Cleanup Use Case
 *
 * Scans the database for exact untouched seeded demo records and returns
 * planned cleanup counts, protected candidates, and any safety blockers.
 */

import { inject, injectable } from "inversify";
import { DI_TOKENS } from "@/di/types";
import type { ILoggerService } from "@/core/services";
import type {
  DemoDataCleanupPreview,
  IDemoDataCleanupRepository,
} from "@/core/repositories/demo-data-cleanup.repository.interface";
import { LogExecution } from "@/lib/decorators";

@injectable()
export class PreviewDemoDataCleanupUseCase {
  constructor(
    @inject(DI_TOKENS.IDemoDataCleanupRepository)
    private readonly demoDataCleanupRepository: IDemoDataCleanupRepository,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
  ) {}

  @LogExecution("system.demo-data-cleanup.preview")
  async execute(): Promise<DemoDataCleanupPreview> {
    this.logger.info("Previewing demo data cleanup");
    return this.demoDataCleanupRepository.preview();
  }
}
