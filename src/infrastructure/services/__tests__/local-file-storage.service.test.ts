import { describe, expect, it, vi } from "vitest";
import { LocalFileStorageService } from "../local-file-storage.service";

const mockLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  startTimer: vi.fn(() => ({ startTime: Date.now() })),
  endTimer: vi.fn(),
};

const mockIdGenerator = {
  generateId: vi.fn(() => "clqtest1234567890abcdef12"),
};

describe("LocalFileStorageService path containment", () => {
  const service = new LocalFileStorageService(
    mockLogger as never,
    mockIdGenerator as never,
  );

  it.each([
    ".env.local",
    ".env.production",
    "package.json",
    "../outside.txt",
    "public/uploads/../../.env.local",
    "/etc/passwd",
    "public/uploads/2026/01/test.pdf\0.png",
  ])("rejects path outside uploads directory: %s", async (unsafePath) => {
    await expect(service.readFile(unsafePath, "binary")).rejects.toThrow(
      "Invalid file path",
    );
    expect(await service.fileExists(unsafePath)).toBe(false);
  });

  it("normalizes valid upload URLs for public/uploads and uploads paths", () => {
    expect(service.getFileUrl("public/uploads/2026/01/sample.pdf")).toBe(
      "/uploads/2026/01/sample.pdf",
    );
    expect(service.getFileUrl("uploads/2026/01/sample.pdf")).toBe(
      "/uploads/2026/01/sample.pdf",
    );
  });
});
