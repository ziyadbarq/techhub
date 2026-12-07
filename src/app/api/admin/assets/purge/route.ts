/**
 * POST /api/admin/assets/purge
 *
 * Permanently deletes every asset and everything hanging off it (assignments,
 * warranties, maintenance, reservations, disposals, links), so a fresh
 * import starts from an empty inventory. CIs, Intune devices and services
 * stay and are only unlinked. There is no undo.
 *
 * System administrators only. Run from the browser console while signed in:
 *
 *   fetch("/api/admin/assets/purge", {
 *     method: "POST",
 *     headers: { "Content-Type": "application/json" },
 *     body: JSON.stringify({ confirm: "DELETE ALL ASSETS" }),
 *   }).then((r) => r.json())
 */

import { NextResponse, type NextRequest } from "next/server";
import { purgeAllAssetsAction } from "@/interface-adapters/controllers/asset.controller";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    confirm?: unknown;
  } | null;
  const confirm = typeof body?.confirm === "string" ? body.confirm : "";

  const result = await purgeAllAssetsAction(confirm);
  if (!result.success) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: 400 },
    );
  }
  return NextResponse.json({ ok: true, ...result.data });
}
