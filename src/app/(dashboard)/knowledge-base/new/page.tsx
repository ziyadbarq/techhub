import { requireFeature } from "@/lib/features/server";
import { hasPermission, requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handlePermissionRedirect } from "@/lib/permissions/handle-permission-redirect";
import { InsufficientPermissionsError } from "@/core/domain/errors/rbac-errors";
import { KnowledgeComposer } from "@/components/knowledge-base/KnowledgeComposer";
import { canManageKnowledgeFolder } from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";

export default async function CreateKnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string; type?: string }>;
}) {
  const { folder, type } = await searchParams;
  await requireFeature(FEATURE_FLAGS.KNOWLEDGE_BASE);
  try {
    await requirePermission(PERMISSIONS.KNOWLEDGE_BASE_VIEW);
    const canCreateGlobal =
      (await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_CREATE)) ||
      (await hasPermission(PERMISSIONS.KNOWLEDGE_BASE_UPDATE));
    if (!canCreateGlobal) {
      if (!folder) {
        throw new InsufficientPermissionsError(
          PERMISSIONS.KNOWLEDGE_BASE_CREATE,
        );
      }
      const userId = await getCurrentUserId();
      if (!userId || !(await canManageKnowledgeFolder(folder, userId))) {
        throw new InsufficientPermissionsError(
          PERMISSIONS.KNOWLEDGE_BASE_CREATE,
        );
      }
    }
  } catch (error) {
    handlePermissionRedirect(error, "/knowledge-base/new");
    throw error;
  }
  return (
    <KnowledgeComposer
      initialFolderId={folder ?? null}
      initialSourceType={type === "pdf" ? "PDF" : "EDITOR"}
    />
  );
}
