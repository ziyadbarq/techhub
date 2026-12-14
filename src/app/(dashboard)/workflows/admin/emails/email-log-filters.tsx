"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

export function EmailLogFilters({
  types,
  type,
  status,
  q,
}: {
  types: Array<{ key: string; label: string }>;
  type: string;
  status: string;
  q: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const hasFilters = Boolean(type || status || q);

  function apply(formData: FormData) {
    const next = new URLSearchParams();
    const nextType = String(formData.get("type") ?? "").trim();
    const nextStatus = String(formData.get("status") ?? "").trim();
    const nextQ = String(formData.get("q") ?? "").trim();
    if (nextType) next.set("type", nextType);
    if (nextStatus) next.set("status", nextStatus);
    if (nextQ) next.set("q", nextQ);
    const query = next.toString();
    startTransition(() => {
      router.push(`/workflows/admin/emails${query ? `?${query}` : ""}`);
    });
  }

  return (
    <form
      action={apply}
      className="bg-muted flex flex-wrap items-end gap-3 rounded-lg border px-3 py-3"
      aria-busy={pending}
    >
      <label className="min-w-[10rem] flex-1 space-y-1">
        <span className="text-muted-foreground block text-xs">Type</span>
        <NativeSelect
          name="type"
          defaultValue={type}
          className="bg-background w-full"
        >
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="min-w-[8rem] space-y-1">
        <span className="text-muted-foreground block text-xs">Result</span>
        <NativeSelect
          name="status"
          defaultValue={status}
          className="bg-background w-full"
        >
          <option value="">All</option>
          <option value="sent">Sent</option>
          <option value="failed">Not sent</option>
        </NativeSelect>
      </label>
      <label className="min-w-[14rem] flex-[2] space-y-1">
        <span className="text-muted-foreground block text-xs">Search</span>
        <Input
          name="q"
          defaultValue={q}
          placeholder="Name, email, or request ref…"
          className="bg-background w-full"
        />
      </label>
      <div className="flex items-center gap-2 pb-0.5">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Filtering…" : "Apply"}
        </Button>
        {hasFilters ? (
          <Button asChild variant="ghost" size="sm">
            <Link href="/workflows/admin/emails">Clear</Link>
          </Button>
        ) : null}
      </div>
    </form>
  );
}
