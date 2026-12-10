import "server-only";

import { getPrisma } from "@/lib/di/get-prisma";
import { hasPermission, hasAny } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { KnowledgeError } from "./access";

export type FolderOwnerRecord = {
  userId: string;
  name: string | null;
  email: string | null;
};

/** Pure helper: true when `folderId` or any ancestor is in `ownedFolderIds`. */
export function isOwnerOfFolderOrAncestor(
  folderId: string,
  ownedFolderIds: ReadonlySet<string>,
  parentById: ReadonlyMap<string, string | null>,
): boolean {
  let current: string | null = folderId;
  const visited = new Set<string>();
  while (current !== null && !visited.has(current)) {
    if (ownedFolderIds.has(current)) return true;
    visited.add(current);
    current = parentById.get(current) ?? null;
  }
  return false;
}

export async function hasGlobalKnowledgeManage(): Promise<boolean> {
  return hasAny([
    PERMISSIONS.KNOWLEDGE_BASE_UPDATE,
    PERMISSIONS.KNOWLEDGE_BASE_CREATE,
    PERMISSIONS.KNOWLEDGE_BASE_PUBLISH,
    PERMISSIONS.KNOWLEDGE_BASE_ARCHIVE,
  ]);
}

export async function hasGlobalKnowledgeUpdate(): Promise<boolean> {
  return hasPermission(PERMISSIONS.KNOWLEDGE_BASE_UPDATE);
}

async function loadFolderTree(): Promise<Map<string, string | null>> {
  const folders = await getPrisma().knowledgeFolder.findMany({
    select: { id: true, parentId: true },
  });
  return new Map(folders.map((folder) => [folder.id, folder.parentId]));
}

/** Direct or ancestor ownership of a folder. */
export async function isKnowledgeFolderOwner(
  folderId: string,
  userId: string,
): Promise<boolean> {
  const [owned, parentById] = await Promise.all([
    getPrisma().knowledgeFolderOwner.findMany({
      where: { userId },
      select: { folderId: true },
    }),
    loadFolderTree(),
  ]);
  if (owned.length === 0) return false;
  return isOwnerOfFolderOrAncestor(
    folderId,
    new Set(owned.map((row) => row.folderId)),
    parentById,
  );
}

/**
 * Global KB manage roles, or ownership of this folder / an ancestor.
 * Root-folder create still requires a global create/update role (no parent).
 */
export async function canManageKnowledgeFolder(
  folderId: string | null | undefined,
  userId: string,
): Promise<boolean> {
  if (await hasGlobalKnowledgeManage()) return true;
  if (!folderId) return false;
  return isKnowledgeFolderOwner(folderId, userId);
}

export async function canManageKnowledgeArticle(
  article: { folderId: string | null },
  userId: string,
): Promise<boolean> {
  if (await hasGlobalKnowledgeManage()) return true;
  if (!article.folderId) return false;
  return isKnowledgeFolderOwner(article.folderId, userId);
}

export async function requireFolderManageAccess(
  folderId: string,
  userId: string,
): Promise<void> {
  if (!(await canManageKnowledgeFolder(folderId, userId))) {
    throw new KnowledgeError(403, "FOLDER_MANAGE_FORBIDDEN");
  }
}

export async function requireArticleManageAccess(
  article: { folderId: string | null },
  userId: string,
): Promise<void> {
  if (!(await canManageKnowledgeArticle(article, userId))) {
    throw new KnowledgeError(403, "ARTICLE_MANAGE_FORBIDDEN");
  }
}

export async function listFolderOwners(
  folderId: string,
): Promise<FolderOwnerRecord[]> {
  const owners = await getPrisma().knowledgeFolderOwner.findMany({
    where: { folderId },
    orderBy: { createdAt: "asc" },
    select: { userId: true },
  });
  if (owners.length === 0) return [];
  const users = await getPrisma().user.findMany({
    where: { id: { in: owners.map((owner) => owner.userId) } },
    select: { id: true, name: true, email: true },
  });
  const byId = new Map(users.map((user) => [user.id, user]));
  return owners.map((owner) => {
    const user = byId.get(owner.userId);
    return {
      userId: owner.userId,
      name: user?.name ?? null,
      email: user?.email ?? null,
    };
  });
}

export async function addFolderOwner(
  folderId: string,
  userId: string,
  actorId: string,
): Promise<void> {
  await requireFolderManageAccess(folderId, actorId);
  const folder = await getPrisma().knowledgeFolder.findUnique({
    where: { id: folderId },
    select: { id: true },
  });
  if (!folder) throw new KnowledgeError(404, "FOLDER_NOT_FOUND");
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) throw new KnowledgeError(404, "USER_NOT_FOUND");

  await getPrisma().$transaction(async (tx) => {
    await tx.knowledgeFolderOwner.upsert({
      where: {
        folderId_userId: { folderId, userId },
      },
      create: { folderId, userId },
      update: {},
    });
    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: "knowledge:folder:owner:add",
        entityType: "knowledge_folder",
        entityId: folderId,
        changes: { ownerUserId: userId },
      },
    });
  });
}

export async function removeFolderOwner(
  folderId: string,
  userId: string,
  actorId: string,
): Promise<void> {
  await requireFolderManageAccess(folderId, actorId);
  const count = await getPrisma().knowledgeFolderOwner.count({
    where: { folderId },
  });
  if (count <= 1) {
    throw new KnowledgeError(409, "LAST_FOLDER_OWNER");
  }
  const existing = await getPrisma().knowledgeFolderOwner.findUnique({
    where: { folderId_userId: { folderId, userId } },
  });
  if (!existing) throw new KnowledgeError(404, "FOLDER_OWNER_NOT_FOUND");

  await getPrisma().$transaction(async (tx) => {
    await tx.knowledgeFolderOwner.delete({
      where: { folderId_userId: { folderId, userId } },
    });
    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: "knowledge:folder:owner:remove",
        entityType: "knowledge_folder",
        entityId: folderId,
        changes: { ownerUserId: userId },
      },
    });
  });
}

export async function ensureFolderCreatorIsOwner(
  folderId: string,
  userId: string,
): Promise<void> {
  await getPrisma().knowledgeFolderOwner.upsert({
    where: { folderId_userId: { folderId, userId } },
    create: { folderId, userId },
    update: {},
  });
}

/**
 * Folder IDs the user can manage via ownership (including descendants of
 * owned folders). Returns `"all"` when a global KB manage role applies.
 */
export async function getManageableFolderIds(
  userId: string,
): Promise<Set<string> | "all"> {
  if (await hasGlobalKnowledgeManage()) return "all";
  const [owned, folders] = await Promise.all([
    getPrisma().knowledgeFolderOwner.findMany({
      where: { userId },
      select: { folderId: true },
    }),
    getPrisma().knowledgeFolder.findMany({
      select: { id: true, parentId: true },
    }),
  ]);
  if (owned.length === 0) return new Set();
  const ownedIds = new Set(owned.map((row) => row.folderId));
  const parentById = new Map(
    folders.map((folder) => [folder.id, folder.parentId]),
  );
  const manageable = new Set<string>();
  for (const folder of folders) {
    if (isOwnerOfFolderOrAncestor(folder.id, ownedIds, parentById)) {
      manageable.add(folder.id);
    }
  }
  return manageable;
}
