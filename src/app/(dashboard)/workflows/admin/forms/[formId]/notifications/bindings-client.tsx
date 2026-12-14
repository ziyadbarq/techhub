"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirm } from "@/components/ui/confirm-dialog";

type RecipientKind = "REQUESTER" | "STEP_ASSIGNEES" | "WATCHERS" | "ROLE";

interface Binding {
  id: string;
  event: string;
  emailTemplateKey: string;
  recipientKind: RecipientKind;
  recipientRoleId: string | null;
  roleName: string | null;
  isActive: boolean;
}

interface Role {
  id: string;
  name: string;
}

interface EmailTemplate {
  key: string;
  subject: string;
}

const EVENT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "request.submitted", label: "Request submitted" },
  { value: "step.activated", label: "Step activated" },
  { value: "step.approved", label: "Step approved" },
  { value: "step.rejected", label: "Step rejected" },
  { value: "request.held", label: "Request placed on hold" },
  { value: "request.resumed", label: "Request resumed" },
  { value: "request.closed", label: "Request closed" },
  { value: "request.cancelled", label: "Request cancelled" },
];

const RECIPIENT_OPTIONS: ReadonlyArray<{
  value: RecipientKind;
  label: string;
}> = [
  { value: "REQUESTER", label: "Requester" },
  { value: "STEP_ASSIGNEES", label: "Step assignees" },
  { value: "WATCHERS", label: "Watchers" },
  { value: "ROLE", label: "Role members" },
];

function eventLabel(event: string): string {
  return EVENT_OPTIONS.find((e) => e.value === event)?.label ?? event;
}

export function NotificationBindingsClient({
  formId,
  isBuiltIn,
  initialBindings,
  emailTemplates,
  roles,
}: {
  formId: string;
  isBuiltIn: boolean;
  initialBindings: Binding[];
  emailTemplates: EmailTemplate[];
  roles: Role[];
}) {
  const router = useRouter();
  const [bindings, setBindings] = useState<Binding[]>(initialBindings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form for adding a new binding
  const [draft, setDraft] = useState<{
    event: string;
    emailTemplateKey: string;
    recipientKind: RecipientKind;
    recipientRoleId: string;
  }>({
    event: EVENT_OPTIONS[0]!.value,
    emailTemplateKey: emailTemplates[0]?.key ?? "",
    recipientKind: "REQUESTER",
    recipientRoleId: "",
  });

  const callApi = async (
    method: "POST" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
  ): Promise<Response> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(path, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || data.error || "Request failed");
      }
      return res;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const addBinding = async () => {
    if (!draft.emailTemplateKey) {
      setError("Pick an email template.");
      return;
    }
    if (draft.recipientKind === "ROLE" && !draft.recipientRoleId) {
      setError("Pick a role.");
      return;
    }
    try {
      const res = await callApi(
        "POST",
        `/api/workflow/admin/forms/${formId}/notification-bindings`,
        {
          event: draft.event,
          emailTemplateKey: draft.emailTemplateKey,
          recipientKind: draft.recipientKind,
          recipientRoleId:
            draft.recipientKind === "ROLE" ? draft.recipientRoleId : null,
          isActive: true,
        },
      );
      const data = (await res.json()) as { binding: Omit<Binding, "roleName"> };
      const role = roles.find((r) => r.id === data.binding.recipientRoleId);
      setBindings((prev) => [
        ...prev,
        { ...data.binding, roleName: role?.name ?? null },
      ]);
      router.refresh();
    } catch {
      // error message already in state
    }
  };

  const toggleActive = async (id: string, next: boolean) => {
    try {
      await callApi(
        "PATCH",
        `/api/workflow/admin/forms/${formId}/notification-bindings/${id}`,
        { isActive: next },
      );
      setBindings((prev) =>
        prev.map((b) => (b.id === id ? { ...b, isActive: next } : b)),
      );
    } catch {
      /* surfaced */
    }
  };

  const remove = async (id: string) => {
    if (
      !(await confirm({
        title: "Delete notification binding?",
        message: "Future events on this form won't trigger this template.",
        confirmLabel: "Delete",
        danger: true,
      }))
    )
      return;
    try {
      await callApi(
        "DELETE",
        `/api/workflow/admin/forms/${formId}/notification-bindings/${id}`,
      );
      setBindings((prev) => prev.filter((b) => b.id !== id));
    } catch {
      /* surfaced */
    }
  };

  const recipientLabel = (b: Binding): string => {
    if (b.recipientKind === "ROLE") {
      return `Role: ${b.roleName ?? "(missing)"}`;
    }
    return (
      RECIPIENT_OPTIONS.find((o) => o.value === b.recipientKind)?.label ??
      b.recipientKind
    );
  };

  return (
    <div className="space-y-6">
      {error ? (
        <div className="bg-destructive/10 text-destructive border-destructive/40 rounded-md border px-3 py-2 text-sm">
          {error}
        </div>
      ) : null}

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="border-border bg-muted border-b">
              <tr className="text-muted-foreground text-xs font-medium uppercase">
                <th className="px-5 py-3">Event</th>
                <th className="px-5 py-3">Email template</th>
                <th className="px-5 py-3">Recipients</th>
                <th className="px-5 py-3">Active</th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {bindings.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="text-muted-foreground px-5 py-8 text-center text-sm"
                  >
                    No notifications attached to this form yet.
                  </td>
                </tr>
              ) : (
                bindings.map((b) => (
                  <tr
                    key={b.id}
                    className="border-border border-b last:border-0"
                  >
                    <td className="text-foreground px-5 py-3 text-sm font-medium">
                      {eventLabel(b.event)}
                      <p className="text-muted-foreground font-mono text-xs">
                        {b.event}
                      </p>
                    </td>
                    <td className="text-foreground px-5 py-3 font-mono text-sm">
                      {b.emailTemplateKey}
                    </td>
                    <td className="text-foreground px-5 py-3 text-sm">
                      {recipientLabel(b)}
                    </td>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        disabled={isBuiltIn || busy}
                        onClick={() => toggleActive(b.id, !b.isActive)}
                        className="cursor-pointer disabled:cursor-not-allowed"
                      >
                        {b.isActive ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="outline">Inactive</Badge>
                        )}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => remove(b.id)}
                        disabled={isBuiltIn || busy}
                        className="text-destructive disabled:text-muted-foreground text-sm hover:underline disabled:no-underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {!isBuiltIn ? (
        <Card className="p-5">
          <h3 className="text-foreground text-base font-semibold">
            Add notification
          </h3>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="text-muted-foreground text-xs">Event</span>
              <select
                value={draft.event}
                onChange={(e) => setDraft({ ...draft, event: e.target.value })}
                className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-3 py-2 text-sm"
              >
                {EVENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-muted-foreground text-xs">
                Email template
              </span>
              <select
                value={draft.emailTemplateKey}
                onChange={(e) =>
                  setDraft({ ...draft, emailTemplateKey: e.target.value })
                }
                className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-3 py-2 text-sm"
              >
                {emailTemplates.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.key} — {t.subject}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-muted-foreground text-xs">Recipients</span>
              <select
                value={draft.recipientKind}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    recipientKind: e.target.value as RecipientKind,
                  })
                }
                className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-3 py-2 text-sm"
              >
                {RECIPIENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {draft.recipientKind === "ROLE" ? (
              <label className="block">
                <span className="text-muted-foreground text-xs">Role</span>
                <select
                  value={draft.recipientRoleId}
                  onChange={(e) =>
                    setDraft({ ...draft, recipientRoleId: e.target.value })
                  }
                  className="border-input bg-card text-foreground mt-1 w-full rounded-md border px-3 py-2 text-sm"
                >
                  <option value="">— Select role —</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span />
            )}
          </div>
          <div className="mt-4">
            <Button onClick={addBinding} disabled={busy}>
              {busy ? "Saving…" : "Add binding"}
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
