"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge, Button, Card } from "@/components/design";
import { RelativeTime } from "@/components/ui/relative-time";

export interface NotificationItemData {
  id: string;
  subject: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  emailedToo: boolean;
  request: {
    id: string;
    referenceNumber: string;
    formName: string;
  } | null;
}

export function NotificationItemCard({ item }: { item: NotificationItemData }) {
  const router = useRouter();
  const [read, setRead] = useState(Boolean(item.readAt));
  const [busy, setBusy] = useState(false);

  async function markRead() {
    if (read || busy) return;
    setBusy(true);
    setRead(true);
    try {
      const response = await fetch("/api/workflow/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [item.id] }),
      });
      if (!response.ok) {
        setRead(false);
      } else {
        router.refresh();
      }
    } catch {
      setRead(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card tone={read ? "white" : "lavender"} bordered={read}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-h5 text-ink">{item.subject}</p>
          <p className="text-body-sm text-slate mt-1">{item.body}</p>
          {item.request ? (
            <p className="text-caption text-stone mt-3">
              <Link
                className="text-charcoal font-mono hover:underline"
                href={`/workflows/requests/${item.request.id}`}
                onClick={() => {
                  if (!read) void markRead();
                }}
              >
                {item.request.referenceNumber}
              </Link>{" "}
              · {item.request.formName}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {item.emailedToo ? <Badge tone="yellow">Emailed too</Badge> : null}
            {!read ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void markRead()}
                className="h-7 px-2 text-xs"
              >
                Mark read
              </Button>
            ) : null}
          </div>
          <span className="text-caption text-stone tabular-nums">
            <RelativeTime value={item.createdAt} />
          </span>
        </div>
      </div>
    </Card>
  );
}
