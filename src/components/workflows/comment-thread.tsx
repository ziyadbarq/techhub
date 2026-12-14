"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useDateFormat } from "@/contexts/user-preferences-context";
import { UserQuickCard } from "./user-quick-card";

interface User {
  id: string;
  name: string | null;
  email: string;
}

interface AttachmentRef {
  id: string;
  filename: string;
  contentType: string;
  byteSize: number;
}

interface Comment {
  id: string;
  body: string;
  author: User;
  attachments: AttachmentRef[];
  createdAt: string;
}

interface AttachmentRow extends AttachmentRef {
  uploadedBy: User;
  fieldKey: string | null;
  commentId: string | null;
  createdAt: string;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function CommentThread({ requestId }: { requestId: string }) {
  const { formatDateTime } = useDateFormat();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [attachments, setAttachments] = useState<AttachmentRow[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    const [commentsRes, attRes] = await Promise.all([
      fetch(`/api/workflow/requests/${requestId}/comments`),
      fetch(`/api/workflow/requests/${requestId}/attachments`),
    ]);
    if (commentsRes.ok) {
      const body = (await commentsRes.json()) as { comments: Comment[] };
      setComments(body.comments);
    }
    if (attRes.ok) {
      const body = (await attRes.json()) as { attachments: AttachmentRow[] };
      setAttachments(body.attachments);
    }
  }, [requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function postComment() {
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/workflow/requests/${requestId}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: body.trim() }),
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || data.error || "Failed");
      }
      setBody("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const response = await fetch(
        `/api/workflow/requests/${requestId}/attachments`,
        {
          method: "POST",
          body: fd,
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || data.error || "Upload failed");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Discussion & files</h2>
        <span className="text-muted-foreground text-xs">
          {comments?.length ?? 0} comment(s) · {attachments.length} file(s)
        </span>
      </div>

      {/* New comment composer */}
      <div className="mt-4 space-y-3">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="Add a comment, ask a question, share context…"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadFile(f);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
            >
              Attach file
            </Button>
          </div>
          <Button
            onClick={postComment}
            disabled={!body.trim() || busy}
            variant="default"
            size="sm"
          >
            {busy ? "Posting…" : "Post comment"}
          </Button>
        </div>
        {error ? (
          <p className="text-destructive text-sm">{error}</p>
        ) : null}
      </div>

      {/* Attachments list (request-level: not tied to a specific comment) */}
      {attachments.filter((a) => !a.commentId).length > 0 ? (
        <div className="mt-6">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            Files on this request
          </p>
          <ul className="mt-2 space-y-1">
            {attachments
              .filter((a) => !a.commentId)
              .map((a) => (
                <li
                  key={a.id}
                  className="border-border bg-muted flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <a
                    href={`/api/workflow/attachments/${a.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-info text-sm font-medium hover:underline"
                  >
                    {a.filename}
                  </a>
                  <span className="text-muted-foreground text-xs">
                    {formatBytes(a.byteSize)} ·{" "}
                    <UserQuickCard
                      userId={a.uploadedBy.id}
                      name={a.uploadedBy.name || a.uploadedBy.email}
                    />{" "}
                    · {formatDateTime(a.createdAt)}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {/* Comment thread */}
      <div className="mt-6 space-y-4">
        {comments === null ? (
          <p className="text-muted-foreground text-sm">Loading…</p>
        ) : comments.length === 0 ? (
          <p className="text-muted-foreground text-sm">No comments yet.</p>
        ) : (
          comments.map((c) => (
            <div
              key={c.id}
              className="bg-card border-border rounded-md border p-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-foreground text-sm font-medium">
                  <UserQuickCard
                    userId={c.author.id}
                    name={c.author.name || c.author.email}
                  />
                </p>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatDateTime(c.createdAt)}
                </span>
              </div>
              <p className="text-foreground mt-2 text-sm whitespace-pre-wrap">
                {c.body}
              </p>
              {c.attachments.length > 0 ? (
                <ul className="mt-3 space-y-1">
                  {c.attachments.map((a) => (
                    <li key={a.id} className="text-xs">
                      <a
                        href={`/api/workflow/attachments/${a.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-info hover:underline"
                      >
                        {a.filename}
                      </a>{" "}
                      <span className="text-muted-foreground">
                        ({formatBytes(a.byteSize)})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
