import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, Buffer>());

vi.mock(
  "@/infrastructure/services/file-storage/gcs-file-storage.service",
  () => ({
    getGcsBucketName: () => "techhub-bucket",
  }),
);
vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: () => ({
      writeFile: async (key: string, content: Buffer) => {
        store.set(key, content);
      },
      fileExists: async (key: string) => store.has(key),
      deleteFile: async (key: string) => {
        store.delete(key);
      },
    }),
  }),
}));

import { avatarKey } from "@/lib/avatars/avatar-key";

import { ImageOptimizationService } from "../image-optimization.service";

const logger = {
  info: vi.fn(),
  debug: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

describe("ImageOptimizationService with a bucket", () => {
  it("stores every size in the bucket and returns URLs that serve them", async () => {
    const png = await sharp({
      create: { width: 400, height: 300, channels: 3, background: "#336699" },
    })
      .png()
      .toBuffer();
    const service = new ImageOptimizationService(logger as never);

    const result = await service.optimizeAvatar(
      png,
      "cmabc1234567890",
      "me.png",
    );

    expect([...store.keys()].sort()).toEqual([
      "avatars/cmabc1234567890/128.webp",
      "avatars/cmabc1234567890/256.webp",
      "avatars/cmabc1234567890/32.webp",
      "avatars/cmabc1234567890/64.webp",
    ]);
    const meta = await sharp(
      store.get(avatarKey("cmabc1234567890", 64))!,
    ).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 64, 64]);
    expect(result.variants[128]).toMatch(
      /^\/api\/avatars\/cmabc1234567890\/[a-z0-9]+\/128\.webp$/,
    );
    // The avatar component swaps the size at the end of the URL.
    expect(result.variants[128].replace(/\/\d+\.webp$/, "/64.webp")).toBe(
      result.variants[64],
    );
  });

  it("removes the stored sizes", async () => {
    const service = new ImageOptimizationService(logger as never);
    await service.deleteAvatarVariants("cmabc1234567890");
    expect(store.size).toBe(0);
  });
});
