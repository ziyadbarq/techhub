import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  KnowledgeError,
  knowledgeErrorResponse,
  requireKnowledgeAccess,
} from "@/lib/knowledge-base/access";
import {
  addFolderOwner,
  listFolderOwners,
  removeFolderOwner,
  requireFolderManageAccess,
} from "@/lib/knowledge-base/folder-owners";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const ownerBodySchema = z.object({
  userId: z.string().min(24).max(25),
});

export async function GET(request: NextRequest, context: Context) {
  try {
    const userId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const { id } = await context.params;
    await requireFolderManageAccess(id, userId);
    const folder = await prisma.knowledgeFolder.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!folder) throw new KnowledgeError(404, "FOLDER_NOT_FOUND");

    const owners = await listFolderOwners(id);
    const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
    let candidates: Array<{
      userId: string;
      name: string | null;
      email: string | null;
    }> = [];
    if (q.length >= 2) {
      const ownerIds = new Set(owners.map((owner) => owner.userId));
      const users = await prisma.user.findMany({
        where: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true, email: true },
        take: 20,
        orderBy: { name: "asc" },
      });
      candidates = users
        .filter((user) => !ownerIds.has(user.id))
        .map((user) => ({
          userId: user.id,
          name: user.name,
          email: user.email,
        }));
    }

    return NextResponse.json({ folder, owners, candidates });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const actorId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    if (Number(request.headers.get("content-length") ?? 0) > 4096) {
      throw new KnowledgeError(413, "OWNER_REQUEST_TOO_LARGE");
    }
    const { id } = await context.params;
    const { userId } = ownerBodySchema.parse(await request.json());
    await addFolderOwner(id, userId, actorId);
    return NextResponse.json(
      { owners: await listFolderOwners(id) },
      { status: 201 },
    );
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  try {
    const actorId = await requireKnowledgeAccess(
      PERMISSIONS.KNOWLEDGE_BASE_VIEW,
    );
    const { id } = await context.params;
    const fromQuery = request.nextUrl.searchParams.get("userId");
    const parsed = fromQuery
      ? ownerBodySchema.parse({ userId: fromQuery })
      : ownerBodySchema.parse(await request.json());
    await removeFolderOwner(id, parsed.userId, actorId);
    return NextResponse.json({ owners: await listFolderOwners(id) });
  } catch (error) {
    return knowledgeErrorResponse(error);
  }
}
