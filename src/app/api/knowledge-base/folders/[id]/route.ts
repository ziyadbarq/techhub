import { NextResponse, type NextRequest } from "next/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { editKnowledgeFolderSchema } from "@/lib/knowledge-base/schema";
import {
  deleteKnowledgeFolder,
  updateKnowledgeFolder,
} from "@/interface-adapters/commands/knowledge-base.command";
import {
  KnowledgeError,
  knowledgeErrorResponse,
  requireKnowledgeAccess,
} from "@/lib/knowledge-base/access";
import {
  hasGlobalKnowledgeManage,
  requireFolderManageAccess,
} from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    if (Number(request.headers.get("content-length") ?? 0) > 4096) {
      throw new KnowledgeError(413, "FOLDER_REQUEST_TOO_LARGE");
    }
    const { id } = await context.params;
    await requireFolderManageAccess(id, userId);
    const data = editKnowledgeFolderSchema.parse(await request.json());
    if (data.parentId !== undefined && data.parentId !== null) {
      // Moving under another folder also requires manage rights on the destination.
      await requireFolderManageAccess(data.parentId, userId);
    } else if (data.parentId === null && !(await hasGlobalKnowledgeManage())) {
      throw new KnowledgeError(403, "FOLDER_MANAGE_FORBIDDEN");
    }
    const folder = await updateKnowledgeFolder({
      id,
      userId,
      name: data.name,
      parentId: data.parentId,
    });
    return NextResponse.json({ folder });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const { id } = await context.params;
    await requireFolderManageAccess(id, userId);
    await deleteKnowledgeFolder({ id, userId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
