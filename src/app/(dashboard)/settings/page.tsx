/**
 * Settings Page — redirects to the unified Profile & Settings page
 */

import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  redirect("/profile?tab=settings");
}
