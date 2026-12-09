/**
 * Cleanup Demo Data Use Case
 *
 * Permanently removes exact untouched seeded demo records (assets, persons,
 * and dependent operational records) in a single transaction after verifying
 * no unexpected production references exist.
 */

import { inject, injectable } from "inversify";
import { DI_TOKENS } from "@/di/types";
import type { ILoggerService } from "@/core/services";
import type {
  DemoDataCleanupResult,
  IDemoDataCleanupRepository,
} from "@/core/repositories/demo-data-cleanup.repository.interface";
import { LogExecution } from "@/lib/decorators";

@injectable()
export class CleanupDemoDataUseCase {
  constructor(
    @inject(DI_TOKENS.IDemoDataCleanupRepository)
    private readonly demoDataCleanupRepository: IDemoDataCleanupRepository,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
  ) {}

  @LogExecution("system.demo-data-cleanup.execute")
  async execute(input: {
    requestedBy: string;
  }): Promise<DemoDataCleanupResult> {
    this.logger.warn("Starting demo data cleanup", {
      requestedBy: input.requestedBy,
    });
    const result = await this.demoDataCleanupRepository.execute();
    this.logger.warn("Demo data cleanup completed", {
      requestedBy: input.requestedBy,
      deletedAssets: result.counts.assets,
      deletedPersons: result.counts.persons,
    });
    return result;
  }
}
