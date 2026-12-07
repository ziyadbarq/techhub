"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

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
      className="flex flex-wrap items-end gap-2"
      aria-busy={pending}
    >
      <label className="space-y-1">
        <span className="text-caption text-stone block">Type</span>
        <select
          name="type"
          defaultValue={type}
          className="border-input bg-background h-9 rounded-md border px-2 text-sm"
        >
          <option value="">All</option>
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1">
        <span className="text-caption text-stone block">Result</span>
        <select
          name="status"
          defaultValue={status}
          className="border-input bg-background h-9 rounded-md border px-2 text-sm"
        >
          <option value="">All</option>
          <option value="sent">Sent</option>
          <option value="failed">Not sent</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="text-caption text-stone block">Search</span>
        <input
          name="q"
          defaultValue={q}
          placeholder="Email, name, reference…"
          className="border-input bg-background h-9 w-48 rounded-md border px-2 text-sm"
        />
      </label>
      <button
        type="submit"
        className="bg-primary text-primary-foreground h-9 rounded-md px-3 text-sm font-medium"
      >
        Filter
      </button>
    </form>
  );
}
