import type { Tx } from "@/core/repositories/workflow";

export interface RenderTemplateOptions {
  /** HTML-escape substituted values (use when rendering HTML email bodies). */
  escapeHtml?: boolean;
}

/**
 * Mustache-style {{variable}} substitution and request-context variable bag
 * builder for workflow email templates and inline notifications.
 */
export interface ITemplateRenderer {
  render(
    input: string,
    vars: Record<string, unknown>,
    options?: RenderTemplateOptions,
  ): string;
  buildRequestVars(
    tx: Tx,
    requestId: string,
    options?: { stepInstanceId?: string | null; appBaseUrl?: string },
  ): Promise<Record<string, unknown>>;
}
