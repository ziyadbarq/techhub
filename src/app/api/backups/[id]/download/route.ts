import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { getDatabaseBackupByIdInternal } from "@/interface-adapters/controllers/database-backup.controller";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { IDatabaseBackupService } from "@/core/services/database-backup.service.interface";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission(PERMISSIONS.DATABASE_BACKUP);

    const { id } = await context.params;

    const backup = await getDatabaseBackupByIdInternal(id);
    if (!backup || backup.toJSON().deletedAt) {
      return NextResponse.json({ error: "Backup not found" }, { status: 404 });
    }

    const backupData = backup.toJSON();
    if (backupData.status !== "COMPLETED") {
      return NextResponse.json(
        { error: "Backup is not completed yet" },
        { status: 409 },
      );
    }

    // On disk (older backups) or in the private bucket.
    const backupService = getContainer().get<IDatabaseBackupService>(
      DI_TOKENS.IDatabaseBackupService,
    );
    if (!(await backupService.backupFileExists(backupData.filePath))) {
      return NextResponse.json(
        { error: "The backup file is missing" },
        { status: 404 },
      );
    }
    const bytes = await backupService.readBackupFile(backupData.filePath);

    const safeFilename = backupData.filename.replace(/["\\\r\n]/g, "_");

    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/sql",
        "Content-Length": bytes.length.toString(),
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "InsufficientPermissionsError" ||
        error.name === "UnauthorizedError")
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
