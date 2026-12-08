"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { repairActiveSsoUsersAction } from "@/interface-adapters/controllers/user-role.controller";

export function RepairSsoUsersButton() {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  async function handleRepair() {
    setRunning(true);
    try {
      const result = await repairActiveSsoUsersAction();
      if (result.success) {
        const { verifiedCount, viewerGrantedCount } = result.data;
        if (verifiedCount === 0 && viewerGrantedCount === 0) {
          toast.info(
            "All active employee accounts are already verified with roles.",
          );
        } else {
          toast.success("SSO user repair completed", {
            description: `Verified ${verifiedCount} account${verifiedCount === 1 ? "" : "s"} and granted Viewer role to ${viewerGrantedCount} account${viewerGrantedCount === 1 ? "" : "s"}.`,
          });
          router.refresh();
        }
      } else {
        toast.error("Failed to repair SSO users", {
          description: result.error,
        });
      }
    } catch {
      toast.error("Failed to repair SSO users");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={running}
      onClick={handleRepair}
    >
      {running ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <ShieldCheck className="h-4 w-4" />
      )}
      Repair SSO Users
    </Button>
  );
}
