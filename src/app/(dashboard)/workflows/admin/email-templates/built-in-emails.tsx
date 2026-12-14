"use client";

import { useState } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { WORKFLOW_EMAIL_TEMPLATE_VARIABLES } from "@/lib/workflows/email-template-variables";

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

const VARIABLES: Array<[string, string]> =
  WORKFLOW_EMAIL_TEMPLATE_VARIABLES.map((v) => [`{{${v.key}}}`, v.description]);

/** The workflow's built-in emails, previewed with sample data. */
export function BuiltInEmails({ emails }: { emails: BuiltInEmail[] }) {
  const [selected, setSelected] = useState(emails[0]?.key ?? "");
  const email = emails.find((e) => e.key === selected) ?? emails[0];
  if (!email) return null;

  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Built-in emails</h2>
      <p className="text-muted-foreground mt-1 max-w-3xl text-sm">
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
                    ? "border-foreground bg-muted"
                    : "border-border hover:border-foreground",
                )}
              >
                <span className="text-foreground block text-sm font-medium">
                  {item.label}
                </span>
                <span className="text-muted-foreground block font-mono text-xs">
                  {item.key}
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[10px] font-semibold",
                      item.emailByDefault
                        ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200"
                        : "bg-muted text-muted-foreground",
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
          <p className="text-muted-foreground text-xs">{email.when}</p>
          <p className="text-sm">
            <span className="text-muted-foreground">Subject: </span>
            <span className="text-foreground font-medium">{email.subject}</span>
          </p>
          <iframe
            title={`Preview: ${email.label}`}
            srcDoc={email.html}
            sandbox=""
            className="border-border h-[560px] w-full rounded-lg border bg-white"
          />
        </div>
      </div>

      <details className="mt-4">
        <summary className="text-foreground cursor-pointer text-sm font-medium">
          Variables for custom templates
        </summary>
        <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
          {VARIABLES.map(([name, meaning]) => (
            <div key={name} className="contents">
              <dt className="text-foreground font-mono text-xs">{name}</dt>
              <dd className="text-muted-foreground text-xs">{meaning}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Card>
  );
}
