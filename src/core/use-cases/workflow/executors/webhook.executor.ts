/**
 * Webhook Step Executor
 *
 * Issues an outbound HTTP request at activation time, optionally mapping
 * response JSON paths back into form fields. The step auto-completes on a
 * 2xx response (or AUTO_FAILs on a non-2xx when `failOnError` is true).
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { injectable } from "inversify";

import { ConfigurationError, InvalidStateError } from "@/core/domain/workflow";
import type { StepConfig, WebhookStepConfig } from "@/core/domain/workflow";
import type {
  ActionResult,
  ActivationResult,
  ExecCtx,
  IStepExecutor,
} from "@/core/repositories/workflow";

const TEMPLATE_RE = /\{\{\s*field\.([^}\s]+)\s*\}\}/g;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
]);

const FORBIDDEN_HEADERS = new Set([
  "host",
  "metadata-flavor",
  "x-google-metadata-request",
  "proxy-authorization",
  "connection",
  "transfer-encoding",
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  if (
    parts.length !== 4 ||
    parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast + reserved
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(normalized);
  if (version === 4) {
    return isPrivateOrReservedIpv4(normalized);
  }
  if (version === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:169.254.169.254)
    const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Mapped) return isPrivateOrReservedIpv4(v4Mapped[1]);
    // Unique local (fc00::/7) and link-local (fe80::/10)
    const firstSegment = Number.parseInt(normalized.split(":")[0] || "0", 16);
    if ((firstSegment & 0xfe00) === 0xfc00) return true;
    if ((firstSegment & 0xffc0) === 0xfe80) return true;
    return false;
  }
  return true;
}

export function sanitizeWebhookHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!FORBIDDEN_HEADERS.has(key.toLowerCase())) {
      safe[key] = value;
    }
  }
  return safe;
}

export async function assertSafeWebhookUrl(
  renderedUrl: string,
  templateUrl?: string,
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(renderedUrl);
  } catch {
    throw new ConfigurationError("Webhook URL is invalid");
  }

  if (parsed.protocol !== "https:") {
    throw new ConfigurationError("Webhook URL must use HTTPS");
  }

  if (parsed.username || parsed.password) {
    throw new ConfigurationError(
      "Webhook URL must not contain embedded credentials",
    );
  }

  // Prevent untrusted template fields from altering the origin (scheme/host/port)
  if (templateUrl && TEMPLATE_RE.test(templateUrl)) {
    TEMPLATE_RE.lastIndex = 0;
    const probeUrl = templateUrl.replace(TEMPLATE_RE, "placeholder");
    let templateParsed: URL;
    try {
      templateParsed = new URL(probeUrl);
    } catch {
      throw new ConfigurationError(
        "Webhook URL template has an invalid base origin",
      );
    }
    if (
      templateParsed.origin !== parsed.origin ||
      templateParsed.hostname.includes("placeholder")
    ) {
      throw new ConfigurationError(
        "Webhook URL template fields may not modify the target origin",
      );
    }
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new ConfigurationError(
      `Webhook target host is not allowed: ${hostname}`,
    );
  }

  if (isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new ConfigurationError("Webhook target IP address is not allowed");
    }
    return parsed;
  }

  let resolved: Array<{ address: string }>;
  try {
    resolved = await lookup(hostname, { all: true });
  } catch {
    throw new ConfigurationError(`Unable to resolve webhook host: ${hostname}`);
  }

  if (resolved.length === 0) {
    throw new ConfigurationError(`Unable to resolve webhook host: ${hostname}`);
  }

  for (const entry of resolved) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new ConfigurationError(
        "Webhook target resolves to a private or reserved IP address",
      );
    }
  }

  return parsed;
}

function renderTemplateString(
  value: string,
  fields: Record<string, unknown>,
): string {
  return value.replace(TEMPLATE_RE, (_, key: string) => {
    const v = fields[key];
    if (v === null || v === undefined) return "";
    if (typeof v === "string") return v;
    return JSON.stringify(v);
  });
}

function renderTemplate(
  value: unknown,
  fields: Record<string, unknown>,
): unknown {
  if (typeof value === "string") return renderTemplateString(value, fields);
  if (Array.isArray(value)) return value.map((v) => renderTemplate(v, fields));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = renderTemplate(v, fields);
    }
    return out;
  }
  return value;
}

const UNSAFE_PATH_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function readJsonPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, part) => {
    if (UNSAFE_PATH_KEYS.has(part)) return undefined;
    if (acc && typeof acc === "object" && Object.hasOwn(acc, part)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}

export interface IHttpClient {
  request(input: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }): Promise<{ status: number; bodyJson: unknown }>;
}

export const fetchHttpClient: IHttpClient = {
  async request(input) {
    const controller = new AbortController();
    const timer = input.timeoutMs
      ? setTimeout(() => controller.abort(), input.timeoutMs)
      : null;
    try {
      const response = await fetch(input.url, {
        method: input.method,
        headers: input.headers,
        body: input.body,
        redirect: "error",
        signal: controller.signal,
      });
      const text = await response.text();
      let bodyJson: unknown = null;
      try {
        bodyJson = text ? JSON.parse(text) : null;
      } catch {
        bodyJson = { raw: text };
      }
      return { status: response.status, bodyJson };
    } finally {
      if (timer) clearTimeout(timer);
    }
  },
};

@injectable()
export class WebhookStepExecutor implements IStepExecutor {
  readonly type = "WEBHOOK" as const;

  private readonly http: IHttpClient = fetchHttpClient;

  async activate(config: StepConfig, exec: ExecCtx): Promise<ActivationResult> {
    const cfg = config as WebhookStepConfig;
    if (!cfg.url) throw new ConfigurationError("Webhook step requires a url");

    const method = cfg.method ?? "POST";
    const headers = sanitizeWebhookHeaders({
      "content-type": "application/json",
      ...(cfg.headers ?? {}),
    });
    const renderedBody = cfg.bodyTemplate
      ? renderTemplate(cfg.bodyTemplate, exec.fieldValues)
      : undefined;
    const body = renderedBody ? JSON.stringify(renderedBody) : undefined;

    const renderedUrl = renderTemplateString(cfg.url, exec.fieldValues);
    const safeUrl = await assertSafeWebhookUrl(renderedUrl, cfg.url);

    const result = await this.http.request({
      url: safeUrl.toString(),
      method,
      headers,
      body,
      timeoutMs: cfg.timeoutMs ?? 30_000,
    });

    const ok = result.status >= 200 && result.status < 300;
    const failOnError = cfg.failOnError !== false;

    // Stash response + status on the StepInstance for audit / debugging.
    const fieldUpdates: Record<string, unknown> = {};
    if (cfg.responseFieldMapping) {
      for (const [fieldKey, jsonPath] of Object.entries(
        cfg.responseFieldMapping,
      )) {
        fieldUpdates[fieldKey] =
          readJsonPath(result.bodyJson, jsonPath) ?? null;
      }
    }

    await exec.tx.stepInstance.update({
      where: { id: exec.stepInstanceId },
      data: {
        outcomeJson: {
          status: result.status,
          bodyJson: result.bodyJson as object | null,
          fieldUpdates,
        } as object,
      },
    });

    if (!ok && failOnError) {
      return {
        kind: "AUTO_FAIL",
        reason: `Webhook returned status ${result.status}`,
      };
    }
    return { kind: "AUTO_COMPLETE" };
  }

  async handleAction(): Promise<ActionResult> {
    throw new InvalidStateError("Webhook steps do not accept user actions");
  }
}
