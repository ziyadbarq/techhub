/**
 * List Settings Use Case
 * Returns all settings merged with registry metadata and resolved values.
 */

import { injectable, inject } from "inversify";
import { DI_TOKENS } from "@/di/types";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type { ISystemSettingRepository } from "@/core/repositories/system-setting.repository.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import {
  getAllSettingDefinitions,
  type SettingDefinition,
} from "@/core/domain/value-objects/settings-registry";
import { LogExecution } from "@/lib/decorators/log-execution.decorator";

export interface SettingWithValue {
  definition: SettingDefinition;
  value: string | null;
  source: "database" | "env" | "default" | "not-set";
  updatedBy: string | null;
  updatedByEmail: string | null;
  updatedAt: Date | null;
  /** True when this server has not applied the current saved setting. */
  pendingRestart: boolean;
}

export interface ListSettingsResponse {
  settings: SettingWithValue[];
  total: number;
}

function displayValue(
  definition: SettingDefinition,
  value: string,
): string | null {
  if (!definition.isSecret) return value;
  return `\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022${value.length > 4 ? value.slice(-4) : ""}`;
}

@injectable()
export class ListSettingsUseCase {
  constructor(
    @inject(DI_TOKENS.ISystemSettingRepository)
    private readonly settingRepository: ISystemSettingRepository,
    @inject(DI_TOKENS.IConfigService)
    private readonly configService: IConfigService,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
  ) {}

  @LogExecution("settings.list")
  async execute(): Promise<ListSettingsResponse> {
    const definitions = getAllSettingDefinitions();
    const dbSettings = await this.settingRepository.findAll();
    const dbMap = new Map(dbSettings.map((s) => [s.key, s]));
    const hydratedVersions = this.configService.getHydratedSettingVersions();

    const settings: SettingWithValue[] = definitions.map((def) => {
      const dbSetting = dbMap.get(def.key);
      const needsRestart =
        def.requiresRestart &&
        !!dbSetting &&
        hydratedVersions[def.key] !== dbSetting.updatedAt.toISOString();

      // Determine value and source
      if (dbSetting?.hasValue()) {
        return {
          definition: def,
          value: displayValue(def, dbSetting.value!),
          source: "database" as const,
          updatedBy: dbSetting.updatedBy,
          updatedByEmail: dbSetting.updatedByEmail,
          updatedAt: dbSetting.updatedAt,
          pendingRestart: needsRestart,
        };
      }

      const envValue = process.env[def.envVarName];
      if (envValue !== undefined && envValue.length > 0) {
        return {
          definition: def,
          value: displayValue(def, envValue),
          source: "env" as const,
          updatedBy: null,
          updatedByEmail: null,
          updatedAt: null,
          pendingRestart: needsRestart,
        };
      }

      if (def.defaultValue !== undefined) {
        return {
          definition: def,
          value: displayValue(def, def.defaultValue),
          source: "default" as const,
          updatedBy: null,
          updatedByEmail: null,
          updatedAt: null,
          pendingRestart: needsRestart,
        };
      }

      return {
        definition: def,
        value: null,
        source: "not-set" as const,
        updatedBy: null,
        updatedByEmail: null,
        updatedAt: null,
        pendingRestart: needsRestart,
      };
    });

    return { settings, total: settings.length };
  }
}
