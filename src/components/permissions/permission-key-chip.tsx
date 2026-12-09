"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

interface PermissionKeyChipProps {
  name: string;
  className?: string;
}

/**
 * Permission key rendered as a monospace chip that copies itself on click.
 * Stops propagation so it can sit inside a clickable table row.
 */
export function PermissionKeyChip({ name, className }: PermissionKeyChipProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(name);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy the permission key");
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Copy permission key"
      aria-label={`Copy permission key ${name}`}
      className={cn(
        "group bg-muted text-foreground hover:bg-accent inline-flex max-w-full items-center gap-1.5 rounded px-2 py-1 font-mono text-xs transition-colors",
        className,
      )}
    >
      <span className="truncate">{name}</span>
      {copied ? (
        <Check className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Copy className="text-muted-foreground h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      )}
    </button>
  );
}
