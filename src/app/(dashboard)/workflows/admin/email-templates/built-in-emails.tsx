"use client";

import { useState } from "react";

import { Card } from "@/components/design";
import { cn } from "@/lib/utils";

export interface BuiltInEmail {
  key: string;
  label: string;
  when: string;
  emailByDefault: boolean;
  subject: string;
  html: string;
  /** A custom template with the same key replaces it. */
  overridden: boolean;
}

const VARIABLES: Array<[string, string]> = [
  ["{{request.referenceNumber}}", "AM-2026-0042"],
  ["{{request.url}}", "Link to the request"],
  ["{{form_name}}", "Request type"],
  ["{{requester_name}}", "Who submitted it"],
  ["{{step_label}}", "The step's name"],
  ["{{step_assignees}}", "Who the step is waiting for"],
  ["{{field.<key>}}", "Any form field's value"],
];

/** The workflow's built-in emails, previewed with sample data. */
export function BuiltInEmails({ emails }: { emails: BuiltInEmail[] }) {
  const [selected, setSelected] = useState(emails[0]?.key ?? "");
  const email = emails.find((e) => e.key === selected) ?? emails[0];
  if (!email) return null;

  return (
    <Card>
      <h2 className="text-h4">Built-in emails</h2>
      <p className="text-body-sm text-stone mt-1 max-w-3xl">
        What TechHub sends for each workflow event. A custom template below with
        the same key replaces it. A person can choose email, in-app or mute per
        form; without a choice, the default below applies.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <ul className="space-y-1">
          {emails.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                onClick={() => setSelected(item.key)}
                className={cn(
                  "w-full rounded-lg border px-3 py-2 text-left transition-colors",
                  item.key === email.key
                    ? "border-[var(--color-ink)] bg-[var(--color-surface-soft)]"
                    : "border-[var(--color-hairline-soft)] hover:border-[var(--color-ink)]",
                )}
              >
                <span className="text-body-sm-medium block text-[var(--color-ink)]">
                  {item.label}
                </span>
                <span className="text-caption text-stone block font-mono">
                  {item.key}
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[10px] font-semibold",
                      item.emailByDefault
                        ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300",
                    )}
                  >
                    {item.emailByDefault ? "Email + in-app" : "In-app only"}
                  </span>
                  {item.overridden ? (
                    <span className="rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
                      Custom template
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className="min-w-0 space-y-2">
          <p className="text-caption text-stone">{email.when}</p>
          <p className="text-body-sm">
            <span className="text-stone">Subject: </span>
            <span className="font-medium text-[var(--color-ink)]">
              {email.subject}
            </span>
          </p>
          <iframe
            title={`Preview: ${email.label}`}
            srcDoc={email.html}
            sandbox=""
            className="h-[560px] w-full rounded-lg border border-[var(--color-hairline-soft)] bg-white"
          />
        </div>
      </div>

      <details className="mt-4">
        <summary className="text-body-sm-medium cursor-pointer text-[var(--color-ink)]">
          Variables for custom templates
        </summary>
        <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
          {VARIABLES.map(([name, meaning]) => (
            <div key={name} className="contents">
              <dt className="font-mono text-xs text-[var(--color-ink)]">
                {name}
              </dt>
              <dd className="text-caption text-stone">{meaning}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Card>
  );
}
