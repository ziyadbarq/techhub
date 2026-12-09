import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/permissions/server", () => ({
  hasPermission: vi.fn(),
  hasAny: vi.fn(),
}));
vi.mock("@/infrastructure/database/prisma/client", () => ({
  prisma: {
    knowledgeFolder: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    knowledgeFolderOwner: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
    },
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
    auditLog: { create: vi.fn() },
  },
}));

import { hasAny, hasPermission } from "@/lib/permissions/server";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  canManageKnowledgeArticle,
  canManageKnowledgeFolder,
  isOwnerOfFolderOrAncestor,
  removeFolderOwner,
} from "../folder-owners";

const permission = vi.mocked(hasPermission);
const anyPermission = vi.mocked(hasAny);
const folders = vi.mocked(prisma.knowledgeFolder.findMany);
const folderFind = vi.mocked(prisma.knowledgeFolder.findUnique);
const ownersFind = vi.mocked(prisma.knowledgeFolderOwner.findMany);
const ownersCount = vi.mocked(prisma.knowledgeFolderOwner.count);
const ownersUnique = vi.mocked(prisma.knowledgeFolderOwner.findUnique);
const tx = vi.mocked(prisma.$transaction);

beforeEach(() => {
  vi.resetAllMocks();
  permission.mockResolvedValue(false);
  anyPermission.mockResolvedValue(false);
});

describe("isOwnerOfFolderOrAncestor", () => {
  it("inherits ownership from ancestor folders", () => {
    const parentById = new Map<string, string | null>([
      ["root", null],
      ["child", "root"],
      ["leaf", "child"],
    ]);
    const owned = new Set(["root"]);
    expect(isOwnerOfFolderOrAncestor("leaf", owned, parentById)).toBe(true);
    expect(isOwnerOfFolderOrAncestor("child", owned, parentById)).toBe(true);
    expect(isOwnerOfFolderOrAncestor("other", owned, parentById)).toBe(false);
  });

  it("matches direct ownership without walking forever on cycles", () => {
    const parentById = new Map<string, string | null>([
      ["a", "b"],
      ["b", "a"],
    ]);
    expect(isOwnerOfFolderOrAncestor("a", new Set(["b"]), parentById)).toBe(
      true,
    );
    expect(isOwnerOfFolderOrAncestor("a", new Set(["c"]), parentById)).toBe(
      false,
    );
  });
});

describe("canManageKnowledgeFolder / article", () => {
  it("allows global KB manage roles without ownership", async () => {
    anyPermission.mockResolvedValue(true);
    await expect(canManageKnowledgeFolder("folder", "u1")).resolves.toBe(true);
    await expect(
      canManageKnowledgeArticle({ folderId: null }, "u1"),
    ).resolves.toBe(true);
  });

  it("denies unfoldered articles to non-global users", async () => {
    await expect(
      canManageKnowledgeArticle({ folderId: null }, "u1"),
    ).resolves.toBe(false);
  });

  it("allows co-owners through ancestor ownership", async () => {
    ownersFind.mockResolvedValue([{ folderId: "root" }] as never);
    folders.mockResolvedValue([
      { id: "root", parentId: null },
      { id: "child", parentId: "root" },
    ] as never);
    await expect(canManageKnowledgeFolder("child", "u1")).resolves.toBe(true);
    await expect(
      canManageKnowledgeArticle({ folderId: "child" }, "u1"),
    ).resolves.toBe(true);
  });

  it("denies non-owners", async () => {
    ownersFind.mockResolvedValue([]);
    folders.mockResolvedValue([{ id: "root", parentId: null }] as never);
    await expect(canManageKnowledgeFolder("root", "u1")).resolves.toBe(false);
  });
});

describe("removeFolderOwner", () => {
  it("blocks removing the last owner", async () => {
    anyPermission.mockResolvedValue(true);
    ownersCount.mockResolvedValue(1);
    await expect(
      removeFolderOwner("folder", "u1", "admin"),
    ).rejects.toMatchObject({ status: 409, message: "LAST_FOLDER_OWNER" });
    expect(ownersUnique).not.toHaveBeenCalled();
  });

  it("removes a co-owner when more than one remains", async () => {
    anyPermission.mockResolvedValue(true);
    ownersCount.mockResolvedValue(2);
    ownersUnique.mockResolvedValue({
      folderId: "folder",
      userId: "u2",
    } as never);
    folderFind.mockResolvedValue({ id: "folder" } as never);
    tx.mockImplementation(async (fn) =>
      fn({
        knowledgeFolderOwner: { delete: vi.fn() },
        auditLog: { create: vi.fn() },
      } as never),
    );
    await expect(
      removeFolderOwner("folder", "u2", "admin"),
    ).resolves.toBeUndefined();
    expect(tx).toHaveBeenCalled();
  });

  it("still allows global UPDATE to manage outside owned folders", async () => {
    anyPermission.mockImplementation(async (keys) =>
      keys.includes(PERMISSIONS.KNOWLEDGE_BASE_UPDATE),
    );
    await expect(canManageKnowledgeFolder("anything", "admin")).resolves.toBe(
      true,
    );
  });
});
