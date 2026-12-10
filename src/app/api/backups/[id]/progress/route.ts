import { NextResponse, type NextRequest } from "next/server";
import Redis from "ioredis";
import type { BackupProgressDto } from "@/interface-adapters/dtos/database-backup.dto";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { InsufficientPermissionsError } from "@/core/domain/errors/rbac-errors";
import { getDatabaseBackupByIdInternal } from "@/interface-adapters/controllers/database-backup.controller";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    try {
      await requirePermission(PERMISSIONS.DATABASE_BACKUP);
    } catch (error) {
      if (error instanceof InsufficientPermissionsError) {
        await requirePermission(PERMISSIONS.DATABASE_RESTORE);
      } else {
        throw error;
      }
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Backup id is required" },
        { status: 400 },
      );
    }

    const redisUrl = process.env.REDIS_URL;
    const backup = await getDatabaseBackupByIdInternal(id);
    if (!backup) {
      return NextResponse.json({ error: "Backup not found" }, { status: 404 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const initial: BackupProgressDto = {
          backupId: id,
          status: backup.toJSON().status,
          stage: backup.toJSON().stage,
          percentage: backup.toJSON().percentage,
          currentStep: backup.toJSON().currentStep,
          errorMessage: backup.toJSON().errorMessage ?? undefined,
        };
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(initial)}\n\n`),
        );

        if (!redisUrl) {
          controller.close();
          return;
        }

        const subscriber = new Redis(redisUrl);
        let closed = false;
        let heartbeat: ReturnType<typeof setInterval> | null = null;

        const cleanup = () => {
          if (closed) return;
          closed = true;
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          void subscriber.quit().catch(() => undefined);
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        };

        const safeEnqueue = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup();
          }
        };

        subscriber.on("error", () => {
          cleanup();
        });

        await subscriber.subscribe(`backup:progress:${id}`);

        heartbeat = setInterval(() => {
          safeEnqueue(": ping\n\n");
        }, 15000);

        subscriber.on("message", (_channel, message) => {
          safeEnqueue(`data: ${message}\n\n`);
          try {
            const data = JSON.parse(message) as BackupProgressDto;
            const status = String(data.status).toUpperCase();
            if (status === "COMPLETED" || status === "FAILED") {
              cleanup();
            }
          } catch (_error) {
            // ignore malformed data
          }
        });

        request.signal.addEventListener("abort", cleanup);
      },
      cancel() {
        // handled by abort
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        Connection: "keep-alive",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    const status =
      error instanceof InsufficientPermissionsError
        ? 403
        : error instanceof Error && error.message === "Not authenticated"
          ? 401
          : 500;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to stream backup progress",
      },
      { status },
    );
  }
}
