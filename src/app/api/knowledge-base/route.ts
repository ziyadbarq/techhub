import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { hasPermission } from "@/lib/permissions/server";
import {
  requireKnowledgeAccess,
  canReadRestricted,
  requireClassification,
  knowledgeErrorResponse,
  KnowledgeError,
} from "@/lib/knowledge-base/access";
import {
  createKnowledgeSchema,
  blocksToText,
} from "@/lib/knowledge-base/schema";
import { createArticle } from "@/lib/knowledge-base/revisions";
import { requireKnowledgeFolder } from "@/lib/knowledge-base/folders";
import {
  getManageableFolderIds,
  requireFolderManageAccess,
} from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const mayEdit = await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_UPDATE);
    const restricted = await canReadRestricted();
    const manageable = await getManageableFolderIds(userId);
    const canManageAny = manageable === "all" || manageable.size > 0;
    const manageRequested =
      request.nextUrl.searchParams.get("mode") === "manage";
    const manage = manageRequested && canManageAny;
    const q = (request.nextUrl.searchParams.get("q") ?? "")
      .trim()
      .toLowerCase()
      .slice(0, 100);

    const folderFilter: Prisma.KnowledgeArticleWhereInput =
      manage && manageable !== "all"
        ? { folderId: { in: [...manageable] } }
        : {};

    const searchFilter: Prisma.KnowledgeArticleWhereInput = q
      ? manage
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { summary: { contains: q, mode: "insensitive" } },
              { plainText: { contains: q, mode: "insensitive" } },
            ],
          }
        : {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { summary: { contains: q, mode: "insensitive" } },
              { plainText: { contains: q, mode: "insensitive" } },
              {
                revisions: {
                  some: {
                    OR: [
                      { title: { contains: q, mode: "insensitive" } },
                      { summary: { contains: q, mode: "insensitive" } },
                      { plainText: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }
      : {};

    const items = await prisma.knowledgeArticle.findMany({
      where: {
        isArchived: false,
        ...(manage ? folderFilter : { publishedVersion: { not: null } }),
        ...searchFilter,
      },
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

    const published = items.filter((item) => item.publishedVersion != null);
    const revisions = await prisma.knowledgeRevision.findMany({
      where: {
        OR: published.map((article) => ({
          articleId: article.id,
          version: article.publishedVersion!,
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
    const publishedById = new Map(revisions.map((r) => [r.articleId, r]));
    const needingAgreement = revisions.filter((r) => r.requiresAcknowledgement);
    const agreements = needingAgreement.length
      ? await prisma.knowledgeAcknowledgement.findMany({
          where: {
            userId,
            OR: needingAgreement.map((r) => ({
              articleId: r.articleId,
              version: r.version,
            })),
          },
          select: { articleId: true },
        })
      : [];
    const agreedIds = new Set(agreements.map((a) => a.articleId));

    const filtered = items.flatMap((item) => {
      const publishedRevision = publishedById.get(item.id);
      const active = manage ? item : publishedRevision;
      if (!active) return [];
      if (active.classification === "RESTRICTED" && !restricted) return [];
      const searchText = manage
        ? item.title + " " + (item.summary ?? "") + " " + (item.plainText ?? "")
        : (publishedRevision?.title ?? "") +
          " " +
          (publishedRevision?.summary ?? "") +
          " " +
          (publishedRevision?.plainText ?? "");
      if (q && !searchText.toLowerCase().includes(q)) return [];
      const canManageItem =
        manageable === "all" ||
        (item.folderId != null && manageable.has(item.folderId));
      return [
        {
          id: item.id,
          folderId: item.folderId,
          title: active.title,
          summary: active.summary,
          category: active.category,
          classification: active.classification,
          sourceType: active.sourceType,
          version: manage ? item.version : item.publishedVersion,
          publishedVersion: item.publishedVersion,
          requiresAcknowledgement: active.requiresAcknowledgement,
          updatedAt: item.updatedAt,
          hasDraft: item.publishedVersion !== item.version,
          agreed: publishedRevision?.requiresAcknowledgement
            ? agreedIds.has(item.id)
            : null,
          canManage: canManageItem,
        },
      ];
    });
    return NextResponse.json({
      items: filtered,
      canEdit: mayEdit || canManageAny,
      canManageAny,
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
    if (Number(request.headers.get("content-length") ?? 0) > 160_000) {
      return NextResponse.json(
        { error: "DOCUMENT_TOO_LARGE" },
        { status: 413 },
      );
    }
    const data = createKnowledgeSchema.parse(await request.json());
    const canCreateGlobal =
      (await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_CREATE)) ||
      (await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_UPDATE));
    if (!canCreateGlobal) {
      if (!data.folderId) throw new KnowledgeError(403, "FORBIDDEN");
      await requireFolderManageAccess(data.folderId, userId);
    } else {
      await requireKnowledgeFolder(data.folderId);
    }
    await requireClassification(data.classification);
    const plainText = blocksToText(data.blocks);
    if (!plainText.trim()) {
      return NextResponse.json(
        { error: "ARTICLE_CONTENT_REQUIRED" },
        { status: 400 },
      );
    }
    const article = await createArticle(
      {
        ...data,
        blocks: data.blocks as Prisma.InputJsonValue,
        plainText,
      },
      userId,
    );
    return NextResponse.json(
      { id: article.id, version: article.version },
      { status: 201 },
    );
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
