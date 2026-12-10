/**
 * Knowledge base read models for the `/knowledge-base/**` pages and API routes.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { Prisma } from "@/generated/prisma/client";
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

export function findKnowledgeArticleRecord(id: string) {
  return getPrisma().knowledgeArticle.findUnique({ where: { id } });
}

/** Article rows for the knowledge base list, newest first. */
export function listKnowledgeArticleFeed(
  where: Prisma.KnowledgeArticleWhereInput,
) {
  return getPrisma().knowledgeArticle.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 250,
    select: {
      id: true,
      title: true,
      summary: true,
      plainText: true,
      category: true,
      classification: true,
      sourceType: true,
      folderId: true,
      version: true,
      publishedVersion: true,
      updatedAt: true,
      requiresAcknowledgement: true,
    },
  });
}

/** Revision snapshots for the given article versions. */
export function listKnowledgeRevisionsForVersions(
  pairs: Array<{ articleId: string; version: number }>,
) {
  return getPrisma().knowledgeRevision.findMany({
    where: {
      OR: pairs.map((pair) => ({
        articleId: pair.articleId,
        version: pair.version,
      })),
    },
    select: {
      articleId: true,
      version: true,
      title: true,
      summary: true,
      plainText: true,
      category: true,
      classification: true,
      sourceType: true,
      requiresAcknowledgement: true,
    },
  });
}

/** The user's acknowledgements for the given article versions. */
export function listKnowledgeAcknowledgementsForUser(input: {
  userId: string;
  pairs: Array<{ articleId: string; version: number }>;
}) {
  return getPrisma().knowledgeAcknowledgement.findMany({
    where: {
      userId: input.userId,
      OR: input.pairs.map((pair) => ({
        articleId: pair.articleId,
        version: pair.version,
      })),
    },
    select: { articleId: true },
  });
}

export function findKnowledgeAcknowledgement(input: {
  articleId: string;
  version: number;
  userId: string;
}) {
  return getPrisma().knowledgeAcknowledgement.findUnique({
    where: {
      articleId_version_userId: {
        articleId: input.articleId,
        version: input.version,
        userId: input.userId,
      },
    },
    select: { acknowledgedAt: true },
  });
}

/** The user's most recent acknowledgement of an earlier version of the article. */
export function findPreviousKnowledgeAcknowledgement(input: {
  articleId: string;
  userId: string;
  beforeVersion: number;
}) {
  return getPrisma().knowledgeAcknowledgement.findFirst({
    where: {
      articleId: input.articleId,
      userId: input.userId,
      version: { lt: input.beforeVersion },
    },
    orderBy: { version: "desc" },
    select: { version: true },
  });
}

/** The 30 most recent revisions of an article, newest first. */
export function listKnowledgeRevisionHistory(articleId: string) {
  return getPrisma().knowledgeRevision.findMany({
    where: { articleId },
    orderBy: { version: "desc" },
    select: { version: true, createdAt: true, editedById: true },
    take: 30,
  });
}

/** All folders with their owner ids, sorted by name. */
export function listKnowledgeFoldersTree() {
  return getPrisma().knowledgeFolder.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      parentId: true,
      owners: { select: { userId: true }, orderBy: { createdAt: "asc" } },
    },
  });
}

export function listUsersByIdsForKnowledge(ids: string[]) {
  return getPrisma().user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, email: true },
  });
}

export function findKnowledgeFolderIdentity(id: string) {
  return getPrisma().knowledgeFolder.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
}

/** Up to 20 users whose name or email contains the search term, by name. */
export function searchUsersForOwnerPicker(q: string) {
  return getPrisma().user.findMany({
    where: {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, email: true },
    take: 20,
    orderBy: { name: "asc" },
  });
}
