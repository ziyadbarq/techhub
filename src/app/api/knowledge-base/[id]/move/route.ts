import { NextResponse, type NextRequest } from "next/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { moveKnowledgeArticleSchema } from "@/lib/knowledge-base/schema";
import { findKnowledgeArticleRecord } from "@/interface-adapters/queries/knowledge-article.query";
import { moveKnowledgeArticle } from "@/interface-adapters/commands/knowledge-base.command";
import { requireKnowledgeFolder } from "@/lib/knowledge-base/folders";
import {
  KnowledgeError,
  knowledgeErrorResponse,
  requireKnowledgeAccess,
  requireClassification,
} from "@/lib/knowledge-base/access";
import {
  hasGlobalKnowledgeManage,
  requireArticleManageAccess,
  requireFolderManageAccess,
} from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

// Moving an article is organizational metadata. Do not increment its content
// version or invalidate existing published revisions and acknowledgements.
export async function PATCH(request: NextRequest, context: Context) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    if (Number(request.headers.get("content-length") ?? 0) > 4096) {
      throw new KnowledgeError(413, "MOVE_REQUEST_TOO_LARGE");
    }
    const { id } = await context.params;
    const { folderId, expectedVersion } = moveKnowledgeArticleSchema.parse(
      await request.json(),
    );
    const existing = await findKnowledgeArticleRecord(id);
    if (!existing || existing.isArchived)
      throw new KnowledgeError(404, "ARTICLE_NOT_FOUND");
    await requireArticleManageAccess(existing, userId);
    await requireClassification(existing.classification);
    await requireKnowledgeFolder(folderId);
    if (folderId) {
      await requireFolderManageAccess(folderId, userId);
    } else if (!(await hasGlobalKnowledgeManage())) {
      throw new KnowledgeError(403, "ARTICLE_MANAGE_FORBIDDEN");
    }
    await moveKnowledgeArticle({
      id,
      userId,
      expectedVersion,
      fromFolderId: existing.folderId,
      toFolderId: folderId,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
