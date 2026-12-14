"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Eye, Mail, Pencil } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirm } from "@/components/ui/confirm-dialog";
import { FieldLabel } from "@/components/ui/field-label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  EMAIL_TEMPLATE_SAMPLE_VALUES,
  WORKFLOW_EMAIL_TEMPLATE_VARIABLES,
} from "@/lib/workflows/email-template-variables";

interface Template {
  id: string;
  key: string;
  subject: string;
  bodyHtml: string;
  bodyText: string | null;
}

const INSERTABLE_VARIABLES = WORKFLOW_EMAIL_TEMPLATE_VARIABLES.filter(
  (v) => v.insertable,
);

function substituteVariables(template: string): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (match, key: string) => {
    const trimmed = key.trim();
    if (trimmed in EMAIL_TEMPLATE_SAMPLE_VALUES) {
      return EMAIL_TEMPLATE_SAMPLE_VALUES[trimmed]!;
    }
    return `[${trimmed}]`;
  });
}

export function EmailTemplatesClient({ initial }: { initial: Template[] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [editing, setEditing] = useState<Template | null>(null);
  const [draft, setDraft] = useState({
    key: "",
    subject: "",
    bodyHtml: "",
    bodyText: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"edit" | "preview">("edit");

  function startNew() {
    setEditing(null);
    setDraft({ key: "", subject: "", bodyHtml: "", bodyText: "" });
    setView("edit");
  }
  function startEdit(t: Template) {
    setEditing(t);
    setDraft({
      key: t.key,
      subject: t.subject,
      bodyHtml: t.bodyHtml,
      bodyText: t.bodyText ?? "",
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        const response = await fetch(
          `/api/workflow/admin/email-templates/${editing.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subject: draft.subject,
              bodyHtml: draft.bodyHtml,
              bodyText: draft.bodyText || null,
            }),
          },
        );
        if (!response.ok) throw new Error("Failed");
        setList(
          list.map((t) =>
            t.id === editing.id
              ? {
                  ...t,
                  subject: draft.subject,
                  bodyHtml: draft.bodyHtml,
                  bodyText: draft.bodyText || null,
                }
              : t,
          ),
        );
      } else {
        const response = await fetch("/api/workflow/admin/email-templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: draft.key,
            subject: draft.subject,
            bodyHtml: draft.bodyHtml,
            bodyText: draft.bodyText || undefined,
          }),
        });
        if (!response.ok) throw new Error("Failed");
        const body = (await response.json()) as { template: Template };
        setList([...list, body.template]);
      }
      router.refresh();
      startNew();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (
      !(await confirm({
        title: "Delete email template?",
        message:
          "Bindings that reference this template will stop firing emails until you update them.",
        confirmLabel: "Delete",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/workflow/admin/email-templates/${id}`, {
      method: "DELETE",
    });
    setList(list.filter((t) => t.id !== id));
    if (editing?.id === id) startNew();
  }

  function insertVariable(varName: string) {
    const placeholder = `{{${varName}}}`;
    setDraft({
      ...draft,
      bodyHtml: draft.bodyHtml + placeholder,
    });
  }

  const previewSubject = substituteVariables(draft.subject || "(no subject)");
  const previewBody = substituteVariables(
    draft.bodyHtml || "<p>(empty body)</p>",
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card className="p-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Templates</h3>
          <span className="text-muted-foreground text-xs">{list.length}</span>
        </div>
        <ul className="mt-3 space-y-1">
          {list.map((t) => (
            <li
              key={t.id}
              className={
                "flex items-center justify-between gap-2 rounded-md border px-3 py-2 transition " +
                (editing?.id === t.id
                  ? "border-info bg-info/10"
                  : "border-border bg-card hover:border-input hover:bg-muted")
              }
            >
              <button
                onClick={() => startEdit(t)}
                className="min-w-0 flex-1 truncate text-left"
              >
                <span className="text-foreground block truncate font-mono text-xs font-semibold">
                  {t.key}
                </span>
                <span className="text-muted-foreground block truncate text-xs">
                  {t.subject}
                </span>
              </button>
              <button
                onClick={() => remove(t.id)}
                aria-label={`Delete ${t.key}`}
                className="text-muted-foreground hover:bg-destructive/15 hover:text-destructive inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs"
              >
                ×
              </button>
            </li>
          ))}
          {list.length === 0 ? (
            <li className="text-muted-foreground text-sm">No templates yet.</li>
          ) : null}
        </ul>
        <div className="mt-3">
          <Button onClick={startNew} variant="outline" size="sm">
            + New template
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">
              {editing ? `Edit "${editing.key}"` : "New template"}
            </h3>
            <p className="text-muted-foreground mt-1 text-xs">
              Use{" "}
              <code className="bg-muted rounded px-1 font-mono">{`{{variable}}`}</code>{" "}
              placeholders — they&apos;ll be replaced at send time.
            </p>
          </div>

          <div className="border-border bg-muted inline-flex items-center rounded-full border p-0.5">
            <button
              type="button"
              onClick={() => setView("edit")}
              className={
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition " +
                (view === "edit"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
            <button
              type="button"
              onClick={() => setView("preview")}
              className={
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition " +
                (view === "preview"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
          </div>
        </div>

        {view === "edit" ? (
          <div className="mt-4 space-y-3">
            {!editing ? (
              <div className="space-y-2">
                <FieldLabel
                  required
                  helper="Lowercase + dots/underscores allowed."
                >
                  Key
                </FieldLabel>
                <Input
                  value={draft.key}
                  onChange={(e) => setDraft({ ...draft, key: e.target.value })}
                  placeholder="e.g., request.closed"
                  className="font-mono"
                />
              </div>
            ) : null}

            <div className="space-y-2">
              <FieldLabel required>Subject</FieldLabel>
              <Input
                value={draft.subject}
                onChange={(e) =>
                  setDraft({ ...draft, subject: e.target.value })
                }
                placeholder='e.g., "Request {{request.referenceNumber}} closed"'
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-end justify-between gap-2">
                <FieldLabel required>HTML body</FieldLabel>
                <span className="text-muted-foreground text-xs">
                  Click a variable to insert →
                </span>
              </div>

              <div className="border-border bg-muted flex flex-wrap gap-1.5 rounded-lg border p-2">
                {INSERTABLE_VARIABLES.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => insertVariable(v.key)}
                    title={v.description}
                    className="text-foreground border-border bg-card hover:border-brand-accent hover:bg-warning/15 hover:text-warning inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] transition"
                  >
                    {`{{${v.key}}}`}
                  </button>
                ))}
              </div>

              <Textarea
                value={draft.bodyHtml}
                onChange={(e) =>
                  setDraft({ ...draft, bodyHtml: e.target.value })
                }
                rows={12}
                className="font-mono"
                placeholder='<p>Hello {{requester_name}},</p>&#10;<p>Your request <a href="{{request.url}}">{{request.referenceNumber}}</a> was closed.</p>'
              />
            </div>

            <div className="space-y-2">
              <FieldLabel helper="Optional plain-text fallback.">
                Plain text body
              </FieldLabel>
              <Textarea
                value={draft.bodyText}
                onChange={(e) =>
                  setDraft({ ...draft, bodyText: e.target.value })
                }
                rows={4}
              />
            </div>

            {error ? <p className="text-destructive text-sm">{error}</p> : null}

            <div className="flex items-center gap-2">
              <Button
                onClick={save}
                disabled={
                  busy ||
                  !draft.subject ||
                  !draft.bodyHtml ||
                  (!editing && !draft.key)
                }
              >
                {busy ? "Saving…" : editing ? "Save changes" : "Create"}
              </Button>
              <Button
                onClick={() => setView("preview")}
                variant="ghost"
                disabled={!draft.subject && !draft.bodyHtml}
              >
                <Eye className="h-4 w-4" /> See preview
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="border-border bg-muted rounded-2xl border p-4">
              <div className="text-muted-foreground flex items-center gap-2 text-xs">
                <Mail className="h-3.5 w-3.5" />
                <span className="text-xs font-medium uppercase">
                  Inbox preview
                </span>
                <Badge variant="outline" className="ml-auto">
                  Sample data
                </Badge>
              </div>

              <div className="border-border bg-card mt-3 rounded-xl border shadow-xs">
                <div className="border-border border-b px-4 py-3">
                  <div className="text-muted-foreground flex items-center gap-2 text-xs">
                    <span className="text-xs font-medium uppercase">From</span>
                    <span className="text-foreground">
                      TechHub Workflows &lt;notifications@techhub.barq.com&gt;
                    </span>
                  </div>
                  <div className="text-muted-foreground mt-1 flex items-center gap-2 text-xs">
                    <span className="text-xs font-medium uppercase">To</span>
                    <span className="text-foreground">
                      {EMAIL_TEMPLATE_SAMPLE_VALUES.requester_name} &lt;
                      {EMAIL_TEMPLATE_SAMPLE_VALUES.requester_email}&gt;
                    </span>
                  </div>
                  <h4 className="text-foreground mt-2 text-base font-semibold">
                    {previewSubject}
                  </h4>
                </div>

                <iframe
                  sandbox=""
                  srcDoc={previewBody}
                  title="Email template preview"
                  className="h-[420px] w-full border-0 bg-white"
                />
              </div>

              <p className="text-muted-foreground mt-3 text-xs">
                <ArrowRight className="mr-1 inline-block h-3 w-3" />
                Variables are replaced with the sample values above. Real sends
                will use the actual request data.
              </p>
            </div>

            {draft.bodyText ? (
              <details className="border-border bg-card rounded-xl border p-4">
                <summary className="text-foreground cursor-pointer text-sm font-medium">
                  Plain-text fallback
                </summary>
                <pre className="text-foreground mt-3 font-mono text-xs whitespace-pre-wrap">
                  {substituteVariables(draft.bodyText)}
                </pre>
              </details>
            ) : null}
          </div>
        )}
      </Card>
    </div>
  );
}
