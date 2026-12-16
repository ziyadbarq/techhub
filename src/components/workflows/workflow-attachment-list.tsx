/**
 * WorkflowAttachmentList
 *
 * Displays workflow request attachments with FileCard visual thumbnails,
 * file type badge, name, size, download button, and in-place preview using
 * the system's shared AttachmentPreviewDialog.
 */

"use client";

import { useState } from "react";
import { Download, Eye } from "lucide-react";

import {
  AttachmentPreviewDialog,
  canPreviewAttachment,
  type PreviewableAttachment,
} from "@/components/attachments/attachment-preview-dialog";
import { Button } from "@/components/ui/button";
import {
  FileCard,
  type FormatFileProps,
} from "@/components/ui/file-card-collections";

export interface WorkflowAttachmentItem {
  id: string;
  name: string;
  contentType: string | null;
  byteSize: number | null;
  /** Optional secondary metadata (e.g. uploader & timestamp). */
  meta?: string;
}

const KNOWN_FORMATS = new Set<FormatFileProps>([
  "doc",
  "pdf",
  "md",
  "mdx",
  "csv",
  "xls",
  "xlsx",
  "txt",
  "ppt",
  "pptx",
  "zip",
  "rar",
  "tar",
  "gz",
  "code",
  "html",
  "js",
  "jsx",
  "tsx",
  "css",
  "json",
  "img",
  "png",
  "jpg",
  "jpeg",
  "video",
]);

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) {
    return "—";
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileExtension(name: string): string {
  const parts = name.split(".");
  if (parts.length < 2) return "";
  return parts[parts.length - 1].toLowerCase();
}

function getDisplayName(name: string): string {
  const lastDot = name.lastIndexOf(".");
  if (lastDot <= 0) return name.trim();
  return name.slice(0, lastDot).trim();
}

function resolveFileCardFormat(item: WorkflowAttachmentItem): FormatFileProps {
  const ext = getFileExtension(item.name);
  if (ext === "docx") return "doc";
  if (ext === "ts" || ext === "sql" || ext === "py" || ext === "sh") {
    return "code";
  }
  if (ext === "webp" || ext === "gif" || ext === "svg") return "img";
  if (ext === "mp4" || ext === "mov" || ext === "webm") return "video";
  if (KNOWN_FORMATS.has(ext as FormatFileProps)) {
    return ext as FormatFileProps;
  }

  const ct = item.contentType?.toLowerCase() ?? "";
  if (ct === "application/pdf") return "pdf";
  if (ct === "text/csv") return "csv";
  if (ct.includes("spreadsheet") || ct.includes("excel")) return "xlsx";
  if (ct.includes("word")) return "doc";
  if (ct.includes("presentation") || ct.includes("powerpoint")) return "pptx";
  if (ct.startsWith("image/")) return "img";
  if (ct.startsWith("video/")) return "video";
  if (ct.includes("json")) return "json";
  if (ct.includes("zip")) return "zip";
  return "txt";
}

function isPdf(item: WorkflowAttachmentItem): boolean {
  return (
    item.contentType === "application/pdf" ||
    item.name.toLowerCase().endsWith(".pdf")
  );
}

function isImage(item: WorkflowAttachmentItem): boolean {
  if (item.contentType?.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp)$/i.test(item.name);
}

export function WorkflowAttachmentList({
  files,
}: {
  files: WorkflowAttachmentItem[];
}) {
  const [preview, setPreview] = useState<PreviewableAttachment | null>(null);

  if (files.length === 0) return <>—</>;

  return (
    <>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {files.map((file) => {
          const formattedFileSize = formatBytes(file.byteSize);
          const displayName = getDisplayName(file.name);
          const previewItem: PreviewableAttachment = {
            id: file.id,
            fileName: file.name,
            isPDF: isPdf(file),
            isImage: isImage(file),
            formattedFileSize,
            previewUrl: `/api/workflow/attachments/${file.id}`,
            downloadUrl: `/api/workflow/attachments/${file.id}?download=1`,
          };
          const previewable = canPreviewAttachment(previewItem);
          const formatFile = resolveFileCardFormat(file);

          return (
            <li
              key={file.id}
              className="border-border bg-card hover:border-foreground/20 flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <div className="shrink-0 pr-1.5">
                  <FileCard formatFile={formatFile} />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className="text-foreground truncate text-sm font-medium leading-snug"
                    title={file.name}
                  >
                    {displayName}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {formattedFileSize}
                    {file.meta ? ` · ${file.meta}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {previewable ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-foreground h-8 w-8"
                    title="Preview"
                    aria-label={`Preview ${file.name}`}
                    onClick={() => setPreview(previewItem)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                ) : null}
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-foreground h-8 w-8"
                  title="Download"
                >
                  <a
                    href={`/api/workflow/attachments/${file.id}?download=1`}
                    download={file.name}
                    aria-label={`Download ${file.name}`}
                  >
                    <Download className="h-4 w-4" />
                  </a>
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <AttachmentPreviewDialog
        attachment={preview}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      />
    </>
  );
}
