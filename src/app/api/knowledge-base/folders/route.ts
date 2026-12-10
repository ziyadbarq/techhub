import { NextResponse, type NextRequest } from "next/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { hasPermission } from "@/lib/permissions/server";
import { createKnowledgeFolderSchema } from "@/lib/knowledge-base/schema";
import {
  listKnowledgeFoldersTree,
  listUsersByIdsForKnowledge,
} from "@/interface-adapters/queries/knowledge-article.query";
import { createKnowledgeFolder } from "@/interface-adapters/commands/knowledge-base.command";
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
    const folders = await listKnowledgeFoldersTree();
    const ownerUserIds = [
      ...new Set(
        folders.flatMap((folder) => folder.owners.map((o) => o.userId)),
      ),
    ];
    const users =
      ownerUserIds.length > 0
        ? await listUsersByIdsForKnowledge(ownerUserIds)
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

    const created = await createKnowledgeFolder({
      userId,
      name: data.name,
      parentId: data.parentId,
    });
    return NextResponse.json({ folder: created }, { status: 201 });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
