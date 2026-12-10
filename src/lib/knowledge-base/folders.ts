import "server-only";

import { getPrisma } from "@/lib/di/get-prisma";
import { KnowledgeError } from "./access";

export async function requireKnowledgeFolder(
  folderId: string | null | undefined,
): Promise<void> {
  if (folderId == null) return;
  const folder = await getPrisma().knowledgeFolder.findUnique({
    where: { id: folderId },
    select: { id: true },
  });
  if (!folder) throw new KnowledgeError(404, "FOLDER_NOT_FOUND");
}
