import { describe, expect, it } from "vitest";
import {
  assertSafeWebhookUrl,
  isPrivateOrReservedIp,
  sanitizeWebhookHeaders,
} from "../webhook.executor";

describe("WebhookStepExecutor SSRF protection", () => {
  describe("isPrivateOrReservedIp", () => {
    it.each([
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "192.168.1.10",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "::",
      "fc00::1",
      "fe80::1",
      "::ffff:169.254.169.254",
      "::ffff:127.0.0.1",
    ])("blocks private/reserved IP: %s", (ip) => {
      expect(isPrivateOrReservedIp(ip)).toBe(true);
    });

    it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])(
      "allows public IP: %s",
      (ip) => {
        expect(isPrivateOrReservedIp(ip)).toBe(false);
      },
    );
  });

  describe("assertSafeWebhookUrl", () => {
    it("rejects non-HTTPS URLs", async () => {
      await expect(
        assertSafeWebhookUrl("http://example.com/hook"),
      ).rejects.toThrow("HTTPS");
    });

    it("rejects cloud metadata and internal hostnames", async () => {
      await expect(
        assertSafeWebhookUrl(
          "https://metadata.google.internal/computeMetadata/v1/",
        ),
      ).rejects.toThrow("not allowed");
      await expect(
        assertSafeWebhookUrl("https://localhost/internal"),
      ).rejects.toThrow("not allowed");
      await expect(
        assertSafeWebhookUrl("https://service.cluster.internal/api"),
      ).rejects.toThrow("not allowed");
    });

    it("rejects private IP literals", async () => {
      await expect(
        assertSafeWebhookUrl("https://169.254.169.254/latest/meta-data/"),
      ).rejects.toThrow("not allowed");
      await expect(
        assertSafeWebhookUrl("https://10.0.0.5/hook"),
      ).rejects.toThrow("not allowed");
    });

    it("rejects URLs with embedded credentials", async () => {
      await expect(
        assertSafeWebhookUrl("https://user:pass@1.1.1.1/hook"),
      ).rejects.toThrow("credentials");
    });

    it("blocks template interpolation that modifies target origin", async () => {
      await expect(
        assertSafeWebhookUrl(
          "https://evil.example.com/hook",
          "https://{{field.host}}/hook",
        ),
      ).rejects.toThrow("origin");
    });

    it("allows safe HTTPS public IP URLs", async () => {
      const url = await assertSafeWebhookUrl("https://1.1.1.1/webhook");
      expect(url.hostname).toBe("1.1.1.1");
    });
  });

  describe("sanitizeWebhookHeaders", () => {
    it("strips metadata and hop-by-hop headers case-insensitively", () => {
      const sanitized = sanitizeWebhookHeaders({
        "Content-Type": "application/json",
        "Metadata-Flavor": "Google",
        HOST: "169.254.169.254",
        "X-Google-Metadata-Request": "True",
        "X-Custom-Token": "abc",
      });

      expect(sanitized).toEqual({
        "Content-Type": "application/json",
        "X-Custom-Token": "abc",
      });
    });
  });
});
