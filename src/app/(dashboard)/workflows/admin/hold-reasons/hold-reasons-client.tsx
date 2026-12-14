"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface HoldReason {
  id: string;
  key: string;
  label: string;
  isActive: boolean;
}

export function HoldReasonsClient({
  initialReasons,
}: {
  initialReasons: HoldReason[];
}) {
  const router = useRouter();
  const [reasons, setReasons] = useState(initialReasons);
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/workflow/admin/hold-reasons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, label }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Failed");
      }
      const body = (await response.json()) as { holdReason: HoldReason };
      setReasons([...reasons, body.holdReason]);
      setKey("");
      setLabel("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(id: string, isActive: boolean) {
    await fetch(`/api/workflow/admin/hold-reasons/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    setReasons(reasons.map((r) => (r.id === id ? { ...r, isActive } : r)));
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="text-base font-semibold">Add hold reason</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_2fr_auto]">
          <Input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="key (e.g., pending_information)"
            className="font-mono"
          />
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label"
          />
          <Button onClick={add} disabled={!key || !label || busy}>
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
        {error ? (
          <p className="text-destructive mt-3 text-sm">{error}</p>
        ) : null}
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="border-border bg-muted border-b">
              <tr className="text-muted-foreground text-xs font-medium uppercase">
                <th className="px-5 py-3">Key</th>
                <th className="px-5 py-3">Label</th>
                <th className="px-5 py-3">Active</th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {reasons.map((r) => (
                <tr
                  key={r.id}
                  className="border-border border-b last:border-0"
                >
                  <td className="text-foreground px-5 py-3 font-mono text-xs">
                    {r.key}
                  </td>
                  <td className="text-foreground px-5 py-3 text-sm font-medium">
                    {r.label}
                  </td>
                  <td className="px-5 py-3">
                    <input
                      type="checkbox"
                      className="custom-checkbox"
                      checked={r.isActive}
                      onChange={(e) => toggleActive(r.id, e.target.checked)}
                    />
                  </td>
                  <td className="px-5 py-3">
                    {r.isActive ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <Badge variant="outline">Inactive</Badge>
                    )}
                  </td>
                </tr>
              ))}
              {reasons.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="text-muted-foreground px-5 py-12 text-center text-sm"
                  >
                    No hold reasons yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
