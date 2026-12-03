import { NextResponse } from "next/server";

/**
 * Lightweight liveness probe; mode=ready checks core dependencies.
 * Returns 200 so K8s and Docker HEALTHCHECK can verify the process is up.
 * For full system health (DB, Redis, etc.) use GET /api/system-health.
 */
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("mode") === "ready") {
    try {
      const [{ getContainer }, { DI_TOKENS }, { checkCoreHealth }] =
        await Promise.all([
          import("@/di/container"),
          import("@/di/types"),
          import("@/core/use-cases/system-setup/check-core-health"),
        ]);
      const container = getContainer();
      const result = await checkCoreHealth(
        container.get(DI_TOKENS.ISystemSetupRepository),
        container.get(DI_TOKENS.IStorageHealthService),
      );
      return NextResponse.json(
        { ok: result.coreServicesHealthy },
        {
          status: result.coreServicesHealthy ? 200 : 503,
          headers: { "Cache-Control": "no-store" },
        },
      );
    } catch (error) {
      const { logger } = await import("@/lib/logger");
      logger
        .scope("Health")
        .error(
          "readiness",
          "Readiness check failed",
          error instanceof Error ? error : new Error("Unknown readiness error"),
        );
      return NextResponse.json(
        { ok: false },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  }
  return NextResponse.json({ ok: true }, { status: 200 });
}
