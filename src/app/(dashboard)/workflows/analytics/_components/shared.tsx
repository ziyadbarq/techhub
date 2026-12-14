"use client";

import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  Mail,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SeverityLevel } from "@/lib/workflows/analytics";

export function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  const variant =
    severity === "Critical"
      ? "danger"
      : severity === "Warning"
        ? "warning"
        : "success";
  return <Badge variant={variant}>{severity}</Badge>;
}

/** Left-border accent class for pending queue / approver / department rows. */
export function severityBorderClass(severity: SeverityLevel): string {
  if (severity === "Critical") return "border-l-[3px] border-l-rose-500";
  if (severity === "Warning") return "border-l-[3px] border-l-amber-500";
  return "border-l-[3px] border-l-emerald-500";
}

/** Quick Teams chat & mailto follow-up links for an approver or manager. */
export function ContactActions({
  email,
  subject = "Workflow approval follow-up",
}: {
  email: string;
  subject?: string;
}) {
  const teamsUrl = `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(email)}`;
  const mailUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}`;

  return (
    <span className="inline-flex items-center gap-1">
      <a
        href={teamsUrl}
        target="_blank"
        rel="noreferrer"
        title={`Chat with ${email} in Teams`}
        aria-label={`Chat with ${email} in Teams`}
        className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors"
      >
        <MessageSquare className="h-3.5 w-3.5" />
      </a>
      <a
        href={mailUrl}
        title={`Email ${email}`}
        aria-label={`Email ${email}`}
        className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors"
      >
        <Mail className="h-3.5 w-3.5" />
      </a>
    </span>
  );
}

/** Direct download button pointing to /api/workflow/analytics/export. */
export function ExportLinkButton({
  href,
  label = "Export XLSX",
  variant = "outline",
}: {
  href: string;
  label?: string;
  variant?: "primary" | "outline";
}) {
  const styles =
    variant === "primary"
      ? "bg-foreground text-background hover:opacity-90 border-foreground"
      : "bg-card text-foreground hover:bg-muted border-border";

  return (
    <a
      href={href}
      download
      onClick={() => toast.info(`Preparing ${label}...`)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${styles}`}
    >
      <Download className="h-3.5 w-3.5" />
      {label}
    </a>
  );
}

export interface ExportMenuOption {
  label: string;
  href: string;
  description?: string;
}

/** Unified Export dropdown menu with Sonner toast feedback. */
export function ExportMenu({
  label = "Export",
  variant = "outline",
  options,
}: {
  label?: string;
  variant?: "primary" | "outline";
  options: ExportMenuOption[];
}) {
  const styles =
    variant === "primary"
      ? "bg-foreground text-background hover:opacity-90 border-foreground"
      : "bg-card text-foreground hover:bg-muted border-border";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${styles}`}
        >
          <Download className="h-3.5 w-3.5" />
          {label}
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {options.map((opt) => (
          <DropdownMenuItem key={opt.href} asChild>
            <a
              href={opt.href}
              download
              onClick={() => toast.info(`Preparing ${opt.label}...`)}
              className="flex cursor-pointer items-start gap-2"
            >
              <FileSpreadsheet className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium">{opt.label}</div>
                {opt.description ? (
                  <div className="text-muted-foreground text-[11px]">
                    {opt.description}
                  </div>
                ) : null}
              </div>
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Blend two hex colors by weight [0..1] for continuous heat shading. */
export function blendHex(
  startHex: string,
  endHex: string,
  weight: number,
): string {
  const clamp = Math.min(1, Math.max(0, weight));
  const parse = (hex: string) => {
    const clean = hex.replace("#", "").trim();
    const val = Number.parseInt(clean, 16);
    return {
      r: (val >> 16) & 255,
      g: (val >> 8) & 255,
      b: val & 255,
    };
  };
  const from = parse(startHex);
  const to = parse(endHex);
  const r = Math.round(from.r + (to.r - from.r) * clamp);
  const g = Math.round(from.g + (to.g - from.g) * clamp);
  const b = Math.round(from.b + (to.b - from.b) * clamp);
  return `rgb(${r}, ${g}, ${b})`;
}

export function heatColor(ratio: number, isDark: boolean): string {
  const clamped = Math.min(1, Math.max(0, ratio));
  if (isDark) {
    return clamped <= 0.5
      ? blendHex("#1e293b", "#b45309", clamped / 0.5)
      : blendHex("#b45309", "#dc2626", (clamped - 0.5) / 0.5);
  }
  return clamped <= 0.5
    ? blendHex("#fef3c7", "#f59e0b", clamped / 0.5)
    : blendHex("#f59e0b", "#b91c1c", (clamped - 0.5) / 0.5);
}

export function heatTextColor(ratio: number, isDark: boolean): string {
  if (isDark) return "#f8fafc";
  return ratio >= 0.55 ? "#ffffff" : "#0f172a";
}
