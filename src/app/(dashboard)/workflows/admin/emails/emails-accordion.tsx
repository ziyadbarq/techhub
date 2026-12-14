"use client";

import type { ReactNode } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export function EmailsAccordion({
  defaultOpen,
  settingsSummary,
  settings,
  logSummary,
  log,
}: {
  defaultOpen: string[];
  settingsSummary: string;
  settings: ReactNode;
  logSummary: string;
  log: ReactNode;
}) {
  return (
    <Accordion type="multiple" defaultValue={defaultOpen} className="space-y-3">
      <AccordionItem
        value="settings"
        className="bg-card overflow-hidden rounded-xl border px-4"
      >
        <AccordionTrigger className="hover:no-underline">
          <span className="flex flex-col items-start gap-0.5 text-left">
            <span className="text-foreground text-sm font-medium">
              Email settings
            </span>
            <span className="text-muted-foreground text-xs font-normal">
              {settingsSummary}
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-4">{settings}</AccordionContent>
      </AccordionItem>

      <AccordionItem
        value="log"
        className="bg-card overflow-hidden rounded-xl border px-4"
      >
        <AccordionTrigger className="hover:no-underline">
          <span className="flex flex-col items-start gap-0.5 text-left">
            <span className="text-foreground text-sm font-medium">
              Sent emails
            </span>
            <span className="text-muted-foreground text-xs font-normal">
              {logSummary}
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 pb-4">{log}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
