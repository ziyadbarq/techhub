/**
 * Access service spreadsheet read models (roster export and blank template).
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { ExportAccessServicesUseCase } from "@/core/use-cases/access-service";

function getExporter(): ExportAccessServicesUseCase {
  return getContainer().get<ExportAccessServicesUseCase>(
    DI_TOKENS.ExportAccessServicesUseCase,
  );
}

/** Current services in the template's layout, so it can be edited and re-imported. */
export function getAccessServiceRoster(): Promise<string[][]> {
  return getExporter().roster();
}

/** Blank template in the business sheet's layout. */
export function getAccessServiceTemplate(): string[][] {
  return getExporter().template();
}
