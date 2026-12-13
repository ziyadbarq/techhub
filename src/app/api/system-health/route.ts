import { NextResponse } from "next/server";
import {
  checkSystemHealthAction,
  checkSystemHealthStatusAction,
} from "@/interface-adapters/controllers/setup.controller";
import type { SystemHealthCheckDto } from "@/interface-adapters/dtos/system-setup.dto";
import { hasPermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

export const dynamic = "force-dynamic";

type HealthLevel = "healthy" | "degraded" | "unhealthy";

function getHealthLevel(
  coreServicesHealthy: boolean,
  overall: boolean,
  integrationsHealthy: boolean,
): HealthLevel {
  if (!coreServicesHealthy) {
    return "unhealthy";
  }

  // A failing worker or configured integration (Email, Intune, SSO) means
  // the platform is running but degraded, never reported as operational.
  if (!overall || !integrationsHealthy) {
    return "degraded";
  }

  return "healthy";
}

function healthResponse(
  flags: Pick<
    SystemHealthCheckDto,
    "coreServicesHealthy" | "overall" | "integrationsHealthy"
  >,
  details: SystemHealthCheckDto | undefined,
) {
  return NextResponse.json(
    {
      success: true,
      status: getHealthLevel(
        flags.coreServicesHealthy,
        flags.overall,
        flags.integrationsHealthy,
      ),
      checkedAt: new Date().toISOString(),
      ...(details ? { data: details } : {}),
    },
    {
      status: flags.coreServicesHealthy ? 200 : 503,
    },
  );
}

function failedResponse(error: string | undefined) {
  return NextResponse.json(
    {
      success: false,
      status: "unhealthy",
      checkedAt: new Date().toISOString(),
      error: error ?? "Failed to check system health",
    },
    { status: 500 },
  );
}

export async function GET() {
  try {
    // Detailed diagnostics (error strings, missing env vars, migration and
    // seed state) are only returned to users with USERS_MANAGE permission;
    // other callers (including anonymous) get only the overall status.
    const canViewDetails = await hasPermission(PERMISSIONS.USERS_MANAGE);

    if (!canViewDetails) {
      const statusResult = await checkSystemHealthStatusAction();
      if (!statusResult.success) {
        return failedResponse(statusResult.error);
      }
      return healthResponse(statusResult.data, undefined);
    }

    const result = await checkSystemHealthAction();
    if (!result.success) {
      return failedResponse(result.error);
    }
    return healthResponse(result.data, result.data);
  } catch {
    return NextResponse.json(
      {
        success: false,
        status: "unhealthy",
        checkedAt: new Date().toISOString(),
        error: "Failed to check system health",
      },
      { status: 500 },
    );
  }
}
