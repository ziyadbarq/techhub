import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { hasAny } from "@/lib/permissions/server";
import {
  requireKnowledgeAccess,
  requireClassification,
  requireKnowledgeArticle,
  knowledgeErrorResponse,
  KnowledgeError,
} from "@/lib/knowledge-base/access";
import {
  knowledgeActionSchema,
  editKnowledgeSchema,
  blocksToText,
  parseBlocks,
} from "@/lib/knowledge-base/schema";
import {
  editArticle,
  changeArticleStatus,
  deleteArticle,
} from "@/lib/knowledge-base/revisions";
import {
  requireArticleManageAccess,
  requireFolderManageAccess,
  hasGlobalKnowledgeManage,
} from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  try {
    const { id } = await context.params;
    const draft = request.nextUrl.searchParams.get("draft") === "1";
    const versionParam = request.nextUrl.searchParams.get("version");
    const version = versionParam ? Number(versionParam) : undefined;
    const { article, revision, userId, mayDraft } =
      await requireKnowledgeArticle(id, { draft, version });
    const [ack, previousAck, mayReport, history] = await Promise.all([
      article.publishedVersion
        ? prisma.knowledgeAcknowledgement.findUnique({
            where: {
              articleId_version_userId: {
                articleId: article.id,
                version: article.publishedVersion,
                userId,
              },
            },
            select: { acknowledgedAt: true },
          })
        : Promise.resolve(null),
      article.publishedVersion
        ? prisma.knowledgeAcknowledgement.findFirst({
            where: {
              articleId: article.id,
              userId,
              version: { lt: article.publishedVersion },
            },
            orderBy: { version: "desc" },
            select: { version: true },
          })
        : Promise.resolve(null),
      hasAny([
        PERMISSIONS.KNOWLEDGE_BASE_UPDATE,
        PERMISSIONS.KNOWLEDGE_BASE_PUBLISH,
      ]),
      mayDraft
        ? prisma.knowledgeRevision.findMany({
            where: { articleId: id },
            orderBy: { version: "desc" },
            select: { version: true, createdAt: true, editedById: true },
            take: 30,
          })
        : Promise.resolve([]),
    ]);
    return NextResponse.json({
      id: article.id,
      folderId: article.folderId,
      title: revision.title,
      summary: revision.summary,
      category: revision.category,
      classification: revision.classification,
      sourceType: revision.sourceType,
      blocks: revision.sourceType === "EDITOR" ? revision.blocks : null,
      fileName: revision.sourceType === "PDF" ? revision.fileName : null,
      fileSize: revision.sourceType === "PDF" ? revision.fileSize : null,
      version: revision.version,
      latestVersion: article.version,
      publishedVersion: article.publishedVersion,
      updatedAt: article.updatedAt,
      requiresAcknowledgement: revision.requiresAcknowledgement,
      acknowledgedAt: ack?.acknowledgedAt ?? null,
      canEdit: mayDraft,
      previousAgreedVersion: previousAck?.version ?? null,
      canViewAgreements: mayReport,
      revisions: history,
    });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const { id } = await context.params;
    const existing = await prisma.knowledgeArticle.findUnique({
      where: { id },
    });
    if (!existing || existing.isArchived)
      throw new KnowledgeError(404, "ARTICLE_NOT_FOUND");
    await requireArticleManageAccess(existing, userId);
    const data = editKnowledgeSchema.parse(await request.json());
    if (data.folderId !== undefined) {
      if (data.folderId) {
        await requireFolderManageAccess(data.folderId, userId);
      } else if (!(await hasGlobalKnowledgeManage())) {
        throw new KnowledgeError(403, "ARTICLE_MANAGE_FORBIDDEN");
      }
    }
    await requireClassification(existing.classification);
    await requireClassification(data.classification);
    if (existing.sourceType === "EDITOR" && !data.blocks) {
      throw new KnowledgeError(400, "EDITOR_BLOCKS_REQUIRED");
    }
    if (existing.sourceType === "PDF" && data.blocks) {
      throw new KnowledgeError(400, "USE_PDF_UPLOAD_FOR_PDF_DOCUMENTS");
    }
    const blocks = data.blocks ? parseBlocks(data.blocks) : undefined;
    const article = await editArticle(
      id,
      data.expectedVersion,
      {
        title: data.title,
        summary: data.summary,
        category: data.category,
        classification: data.classification,
        requiresAcknowledgement: data.requiresAcknowledgement,
        ...(data.folderId !== undefined ? { folderId: data.folderId } : {}),
        ...(blocks
          ? {
              blocks: blocks as Prisma.InputJsonValue,
              plainText: blocksToText(blocks),
            }
          : {}),
      },
      userId,
    );
    return NextResponse.json({ id: article.id, version: article.version });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const { id } = await context.params;
    const data = knowledgeActionSchema.parse(await request.json());
    const article = await prisma.knowledgeArticle.findUnique({
      where: { id },
    });
    if (!article) throw new KnowledgeError(404, "ARTICLE_NOT_FOUND");
    await requireArticleManageAccess(article, userId);
    await requireClassification(article.classification);
    if (data.action === "delete") {
      await deleteArticle(id, data.expectedVersion, userId);
    } else {
      await changeArticleStatus(id, data.expectedVersion, "publish", userId);
    }
    return NextResponse.json({ ok: true, action: data.action });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
