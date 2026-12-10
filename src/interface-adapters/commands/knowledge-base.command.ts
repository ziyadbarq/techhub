/**
 * Knowledge base write operations for the `/api/knowledge-base/**` routes.
 *
 * Routes run access checks and input validation first; these functions own
 * the transactional persistence and audit trail.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import { KnowledgeError } from "@/lib/knowledge-base/access";
import {
  exceedsFolderDepth,
  wouldCreateFolderCycle,
} from "@/lib/knowledge-base/folders-tree";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export function createKnowledgeFolder(input: {
  userId: string;
  name: string;
  parentId?: string | null;
}) {
  const { userId, name, parentId } = input;
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(88776111)`;
    if (parentId) {
      const tree = await tx.knowledgeFolder.findMany({
        select: { id: true, parentId: true },
      });
      if (!tree.some((node) => node.id === parentId)) {
        throw new KnowledgeError(404, "PARENT_FOLDER_NOT_FOUND");
      }
      if (exceedsFolderDepth(tree, null, parentId)) {
        throw new KnowledgeError(409, "FOLDER_DEPTH_LIMIT");
      }
    }
    const existing = await tx.knowledgeFolder.findFirst({
      where: { parentId, name },
      select: { id: true },
    });
    if (existing) throw new KnowledgeError(409, "FOLDER_NAME_EXISTS");
    const folder = await tx.knowledgeFolder.create({
      data: {
        name,
        parentId,
        createdById: userId,
        updatedById: userId,
      },
    });
    await tx.knowledgeFolderOwner.create({
      data: { folderId: folder.id, userId },
    });
    await tx.auditLog.create({
      data: {
        userId,
        action: "knowledge:folder:create",
        entityType: "knowledge_folder",
        entityId: folder.id,
        changes: { name: folder.name, parentId: folder.parentId },
      },
    });
    return folder;
  });
}

export function updateKnowledgeFolder(input: {
  id: string;
  userId: string;
  name?: string;
  parentId?: string | null;
}) {
  const { id, userId, name, parentId } = input;
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(88776111)`;
    const current = await tx.knowledgeFolder.findUnique({ where: { id } });
    if (!current) throw new KnowledgeError(404, "FOLDER_NOT_FOUND");
    if (parentId !== undefined) {
      const tree = await tx.knowledgeFolder.findMany({
        select: { id: true, parentId: true },
      });
      if (parentId !== null && !tree.some((node) => node.id === parentId)) {
        throw new KnowledgeError(404, "PARENT_FOLDER_NOT_FOUND");
      }
      if (wouldCreateFolderCycle(tree, id, parentId)) {
        throw new KnowledgeError(409, "FOLDER_CYCLE_NOT_ALLOWED");
      }
      if (
        parentId !== current.parentId &&
        exceedsFolderDepth(tree, id, parentId)
      ) {
        throw new KnowledgeError(409, "FOLDER_DEPTH_LIMIT");
      }
    }
    const newParentId = parentId === undefined ? current.parentId : parentId;
    const newName = name ?? current.name;
    const duplicate = await tx.knowledgeFolder.findFirst({
      where: { parentId: newParentId, name: newName, id: { not: id } },
      select: { id: true },
    });
    if (duplicate) throw new KnowledgeError(409, "FOLDER_NAME_EXISTS");
    const updated = await tx.knowledgeFolder.update({
      where: { id },
      data: { name: newName, parentId: newParentId, updatedById: userId },
    });
    await tx.auditLog.create({
      data: {
        userId,
        action: "knowledge:folder:update",
        entityType: "knowledge_folder",
        entityId: id,
        changes: { name: newName, parentId: newParentId },
      },
    });
    return updated;
  });
}

export function deleteKnowledgeFolder(input: { id: string; userId: string }) {
  const { id, userId } = input;
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(88776111)`;
    const current = await tx.knowledgeFolder.findUnique({ where: { id } });
    if (!current) throw new KnowledgeError(404, "FOLDER_NOT_FOUND");
    const [children, articles] = await Promise.all([
      tx.knowledgeFolder.count({ where: { parentId: id } }),
      tx.knowledgeArticle.count({ where: { folderId: id } }),
    ]);
    if (children || articles) throw new KnowledgeError(409, "FOLDER_NOT_EMPTY");
    await tx.knowledgeFolder.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        userId,
        action: "knowledge:folder:delete",
        entityType: "knowledge_folder",
        entityId: id,
        changes: { name: current.name, parentId: current.parentId },
      },
    });
  });
}

/** Moves an article between folders without changing its content version. */
export function moveKnowledgeArticle(input: {
  id: string;
  userId: string;
  expectedVersion: number;
  fromFolderId: string | null;
  toFolderId: string | null;
}) {
  const { id, userId, expectedVersion, fromFolderId, toFolderId } = input;
  return getPrisma().$transaction(async (tx) => {
    const result = await tx.knowledgeArticle.updateMany({
      where: {
        id,
        isArchived: false,
        version: expectedVersion,
        folderId: fromFolderId,
      },
      data: { folderId: toFolderId },
    });
    if (result.count !== 1)
      throw new KnowledgeError(409, "ARTICLE_MOVE_CONFLICT");
    await tx.auditLog.create({
      data: {
        userId,
        action: "knowledge:move",
        entityType: "knowledge_article",
        entityId: id,
        changes: { fromFolderId, toFolderId },
      },
    });
  });
}

/** Records the reader's agreement to the published revision. Idempotent. */
export function acknowledgeKnowledgeArticle(input: {
  articleId: string;
  version: number;
  userId: string;
}) {
  return getPrisma().knowledgeAcknowledgement.upsert({
    where: {
      articleId_version_userId: {
        articleId: input.articleId,
        version: input.version,
        userId: input.userId,
      },
    },
    create: {
      articleId: input.articleId,
      version: input.version,
      userId: input.userId,
    },
    update: {},
    select: { acknowledgedAt: true },
  });
}
