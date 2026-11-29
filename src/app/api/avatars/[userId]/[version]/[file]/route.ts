import { NextResponse, type NextRequest } from "next/server";

import type { IFileStorageService } from "@/core/services/file-storage.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { avatarKey } from "@/infrastructure/services/image-optimization.service";
import { getCurrentUserId } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIZES = new Set([32, 64, 128, 256]);

/**
 * A profile photo from the private bucket. Any signed-in user may see
 * anyone's photo (it shows next to their name across the app); the version
 * in the path changes with every upload, so the browser may keep it.
 */
export async function GET(
  _request: NextRequest,
  context: {
    params: Promise<{ userId: string; version: string; file: string }>;
  },
) {
  if (!(await getCurrentUserId())) {
    return new NextResponse(null, { status: 401 });
  }
  const { userId, file } = await context.params;
  const size = Number(/^(\d+)\.webp$/.exec(file)?.[1]);
  if (!/^[a-z0-9]{10,40}$/i.test(userId) || !SIZES.has(size)) {
    return new NextResponse(null, { status: 404 });
  }
  try {
    const storage = getContainer().get<IFileStorageService>(
      DI_TOKENS.IFileStorageService,
    );
    const bytes = await storage.readFile(avatarKey(userId, size), "binary");
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": bytes.length.toString(),
        "Cache-Control": "private, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
