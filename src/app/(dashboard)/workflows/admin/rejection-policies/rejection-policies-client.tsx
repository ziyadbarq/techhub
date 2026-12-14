"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

interface Policy {
  id: string;
  name: string;
  restartMode: string;
}

export function RejectionPoliciesClient({
  initialPolicies,
}: {
  initialPolicies: Policy[];
}) {
  const [policies, setPolicies] = useState(initialPolicies);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<
    "FULL_RESTART" | "RESUME_FROM_REJECTION_STEP"
  >("FULL_RESTART");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/workflow/admin/rejection-policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, restartMode: mode }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Failed");
      }
      const body = (await response.json()) as { policy: Policy };
      setPolicies([...policies, body.policy]);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function update(id: string, restartMode: string) {
    await fetch(`/api/workflow/admin/rejection-policies/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restartMode }),
    });
    setPolicies(policies.map((p) => (p.id === id ? { ...p, restartMode } : p)));
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="text-base font-semibold">Add policy</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-[2fr_2fr_auto]">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Policy name"
          />
          <NativeSelect
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
          >
            <option value="FULL_RESTART">Full restart</option>
            <option value="RESUME_FROM_REJECTION_STEP">
              Resume from rejection step
            </option>
          </NativeSelect>
          <Button onClick={add} disabled={!name || busy}>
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
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Restart mode</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p) => (
                <tr
                  key={p.id}
                  className="border-border border-b last:border-0"
                >
                  <td className="text-foreground px-5 py-3 text-sm font-medium">
                    {p.name}
                  </td>
                  <td className="px-5 py-3">
                    <NativeSelect
                      value={p.restartMode}
                      onChange={(e) => update(p.id, e.target.value)}
                      className="max-w-xs"
                    >
                      <option value="FULL_RESTART">FULL_RESTART</option>
                      <option value="RESUME_FROM_REJECTION_STEP">
                        RESUME_FROM_REJECTION_STEP
                      </option>
                    </NativeSelect>
                  </td>
                </tr>
              ))}
              {policies.length === 0 ? (
                <tr>
                  <td
                    colSpan={2}
                    className="text-muted-foreground px-5 py-12 text-center text-sm"
                  >
                    No policies yet.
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
