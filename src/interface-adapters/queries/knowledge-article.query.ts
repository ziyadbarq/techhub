/**
 * Knowledge base view queries.
 *
 * Read models for the `/knowledge-base/**` pages.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

/** The fields needed to decide whether a viewer may edit an article. */
export function findKnowledgeArticleAccess(id: string) {
  return getPrisma().knowledgeArticle.findUnique({
    where: { id },
    select: { folderId: true, isArchived: true },
  });
}
