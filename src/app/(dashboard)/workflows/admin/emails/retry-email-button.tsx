"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export function RetryEmailButton({
  notificationId,
}: {
  notificationId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/workflow/admin/emails/retry/${encodeURIComponent(notificationId)}`,
        { method: "POST" },
      );
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        toast.error(data.error || data.message || "Retry failed");
      } else {
        toast.success("Email resent");
      }
      router.refresh();
    } catch {
      toast.error("Could not retry email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={busy}
      onClick={() => void retry()}
      className="h-7 px-2 text-xs"
    >
      {busy ? "Retrying…" : "Retry"}
    </Button>
  );
}
