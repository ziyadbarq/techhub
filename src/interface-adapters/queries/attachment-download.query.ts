/**
 * Attachment download read models: the attachment record and its stored bytes.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { IFileStorageService } from "@/core/services/file-storage.service.interface";
import type { GetAttachmentUseCase } from "@/core/use-cases/attachments/attachment";

export function getAttachmentForDownload(id: string) {
  return getContainer()
    .get<GetAttachmentUseCase>(DI_TOKENS.GetAttachmentUseCase)
    .execute({ id });
}

export function readStoredAttachment(filePath: string) {
  return getContainer()
    .get<IFileStorageService>(DI_TOKENS.IFileStorageService)
    .readFile(filePath, "binary");
}
