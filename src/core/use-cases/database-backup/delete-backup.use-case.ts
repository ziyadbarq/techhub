import { ValidationError } from "@/core/domain/errors/validation.error";
import { inject, injectable } from "inversify";
import { DI_TOKENS } from "@/di/types";
import {
  BackupStatus,
  type DatabaseBackup,
} from "@/core/domain/entities/database-backup.entity";
import type { IDatabaseBackupRepository } from "@/core/repositories/database-backup.repository.interface";
import type { ILoggerService } from "@/core/services";
import type { IDatabaseBackupService } from "@/core/services/database-backup.service.interface";
import { NotFoundError } from "@/core/domain/errors/not-found.error";

export interface DeleteDatabaseBackupInput {
  backupId: string;
  deletedById: string;
}

@injectable()
export class DeleteDatabaseBackupUseCase {
  constructor(
    @inject(DI_TOKENS.IDatabaseBackupRepository)
    private readonly repository: IDatabaseBackupRepository,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
    @inject(DI_TOKENS.IDatabaseBackupService)
    private readonly backupService: IDatabaseBackupService,
  ) {}

  async execute(input: DeleteDatabaseBackupInput): Promise<DatabaseBackup> {
    const backup = await this.repository.findById(input.backupId);
    if (!backup) {
      throw new NotFoundError("Backup not found");
    }

    if (backup.toJSON().status === BackupStatus.RUNNING) {
      throw new ValidationError("Cannot delete a backup while it is running");
    }

    await this.repository.softDelete(input.backupId, input.deletedById);

    // Remove the file, on disk or in the bucket (best effort).
    try {
      await this.backupService.deleteBackupFile(backup.toJSON().filePath);
    } catch (error) {
      this.logger.warn("Failed to delete backup file", {
        backupId: input.backupId,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    return backup;
  }
}
