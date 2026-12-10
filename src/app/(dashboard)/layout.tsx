import type { ReactNode } from "react";
import { DashboardLayoutClient } from "./dashboard-layout-client";
import { getEnabledFeatures } from "@/lib/features/server";

// Required: Dashboard uses auth hooks (useSession) which require cookies
// This prevents static generation errors during build
export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  let initialEnabledFeatures: string[] | undefined;
  try {
    const enabled = await getEnabledFeatures();
    initialEnabledFeatures = [...enabled];
  } catch {
    // Fall back to client fetch if Redis/DB is temporarily unavailable
  }

  return (
    <DashboardLayoutClient initialEnabledFeatures={initialEnabledFeatures}>
      {children}
    </DashboardLayoutClient>
  );
}
