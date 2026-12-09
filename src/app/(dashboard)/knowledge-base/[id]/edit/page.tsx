import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handlePermissionRedirect } from "@/lib/permissions/handle-permission-redirect";
import { InsufficientPermissionsError } from "@/core/domain/errors/rbac-errors";
import { prisma } from "@/infrastructure/database/prisma/client";
import { KnowledgeComposer } from "@/components/knowledge-base/KnowledgeComposer";
import { canManageKnowledgeArticle } from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";

export default async function EditKnowledgePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireFeature(FEATURE_FLAGS.KNOWLEDGE_BASE);
  try {
    await requirePermission(PERMISSIONS.KNOWLEDGE_BASE_VIEW);
    const userId = await getCurrentUserId();
    const article = await prisma.knowledgeArticle.findUnique({
      where: { id },
      select: { folderId: true, isArchived: true },
    });
    if (!userId || !article || article.isArchived) {
      throw new InsufficientPermissionsError(PERMISSIONS.KNOWLEDGE_BASE_UPDATE);
    }
    if (!(await canManageKnowledgeArticle(article, userId))) {
      throw new InsufficientPermissionsError(PERMISSIONS.KNOWLEDGE_BASE_UPDATE);
    }
  } catch (error) {
    handlePermissionRedirect(error, "/knowledge-base/" + id + "/edit");
    throw error;
  }
  return <KnowledgeComposer articleId={id} />;
}
