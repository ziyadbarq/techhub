import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { hasPermission } from "@/lib/permissions/server";
import { createKnowledgeFolderSchema } from "@/lib/knowledge-base/schema";
import { exceedsFolderDepth } from "@/lib/knowledge-base/folders-tree";
import {
  KnowledgeError,
  knowledgeErrorResponse,
  requireKnowledgeAccess,
} from "@/lib/knowledge-base/access";
import {
  hasGlobalKnowledgeManage,
  isKnowledgeFolderOwner,
  isOwnerOfFolderOrAncestor,
} from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const globalManage = await hasGlobalKnowledgeManage();
    const folders = await prisma.knowledgeFolder.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        parentId: true,
        owners: { select: { userId: true }, orderBy: { createdAt: "asc" } },
      },
    });
    const ownerUserIds = [
      ...new Set(
        folders.flatMap((folder) => folder.owners.map((o) => o.userId)),
      ),
    ];
    const users =
      ownerUserIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: ownerUserIds } },
            select: { id: true, name: true, email: true },
          })
        : [];
    const userById = new Map(users.map((user) => [user.id, user]));
    const parentById = new Map(
      folders.map((folder) => [folder.id, folder.parentId]),
    );
    const ownedIds = new Set(
      folders
        .filter((folder) =>
          folder.owners.some((owner) => owner.userId === userId),
        )
        .map((folder) => folder.id),
    );

    return NextResponse.json({
      folders: folders.map((folder) => ({
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        canManage:
          globalManage ||
          isOwnerOfFolderOrAncestor(folder.id, ownedIds, parentById),
        owners: folder.owners.map((owner) => {
          const user = userById.get(owner.userId);
          return {
            userId: owner.userId,
            name: user?.name ?? null,
            email: user?.email ?? null,
          };
        }),
      })),
      canManageAny:
        globalManage ||
        folders.some((folder) =>
          isOwnerOfFolderOrAncestor(folder.id, ownedIds, parentById),
        ),
    });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    if (Number(request.headers.get("content-length") ?? 0) > 4096) {
      throw new KnowledgeError(413, "FOLDER_REQUEST_TOO_LARGE");
    }
    const data = createKnowledgeFolderSchema.parse(await request.json());
    const canCreateGlobal =
      (await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_CREATE)) ||
      (await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_UPDATE));
    if (!canCreateGlobal) {
      if (!data.parentId) throw new KnowledgeError(403, "FORBIDDEN");
      if (!(await isKnowledgeFolderOwner(data.parentId, userId))) {
        throw new KnowledgeError(403, "FORBIDDEN");
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(88776111)`;
      if (data.parentId) {
        const tree = await tx.knowledgeFolder.findMany({
          select: { id: true, parentId: true },
        });
        if (!tree.some((node) => node.id === data.parentId)) {
          throw new KnowledgeError(404, "PARENT_FOLDER_NOT_FOUND");
        }
        if (exceedsFolderDepth(tree, null, data.parentId)) {
          throw new KnowledgeError(409, "FOLDER_DEPTH_LIMIT");
        }
      }
      const existing = await tx.knowledgeFolder.findFirst({
        where: { parentId: data.parentId, name: data.name },
        select: { id: true },
      });
      if (existing) throw new KnowledgeError(409, "FOLDER_NAME_EXISTS");
      const folder = await tx.knowledgeFolder.create({
        data: {
          name: data.name,
          parentId: data.parentId,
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
    return NextResponse.json({ folder: created }, { status: 201 });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
