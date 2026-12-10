import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockTx } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    knowledgeFolder: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    knowledgeFolderOwner: {
      create: vi.fn(),
    },
    knowledgeArticle: {
      count: vi.fn(),
      updateMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };

  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    knowledgeAcknowledgement: {
      upsert: vi.fn(),
    },
  };

  return { mockPrisma: prisma, mockTx: tx };
});

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: () => mockPrisma,
  }),
}));

import type { KnowledgeError } from "@/lib/knowledge-base/access";
import {
  acknowledgeKnowledgeArticle,
  createKnowledgeFolder,
  deleteKnowledgeFolder,
  moveKnowledgeArticle,
  updateKnowledgeFolder,
} from "../knowledge-base.command";

describe("knowledge-base.command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTx.$queryRaw.mockResolvedValue([{ locked: 1 }]);
  });

  describe("createKnowledgeFolder", () => {
    it("creates a root folder, adds the creator as owner, and writes an audit log", async () => {
      mockTx.knowledgeFolder.findFirst.mockResolvedValue(null);
      mockTx.knowledgeFolder.create.mockResolvedValue({
        id: "folder-1",
        name: "Policies",
        parentId: null,
      });

      const created = await createKnowledgeFolder({
        userId: "user-1",
        name: "Policies",
        parentId: null,
      });

      expect(created).toEqual({
        id: "folder-1",
        name: "Policies",
        parentId: null,
      });
      expect(mockTx.$queryRaw).toHaveBeenCalledTimes(1);
      expect(mockTx.knowledgeFolderOwner.create).toHaveBeenCalledWith({
        data: { folderId: "folder-1", userId: "user-1" },
      });
      expect(mockTx.auditLog.create).toHaveBeenCalledWith({
        data: {
          userId: "user-1",
          action: "knowledge:folder:create",
          entityType: "knowledge_folder",
          entityId: "folder-1",
          changes: { name: "Policies", parentId: null },
        },
      });
    });

    it("throws 404 when parentId does not exist", async () => {
      mockTx.knowledgeFolder.findMany.mockResolvedValue([
        { id: "other", parentId: null },
      ]);

      await expect(
        createKnowledgeFolder({
          userId: "user-1",
          name: "Sub",
          parentId: "missing",
        }),
      ).rejects.toMatchObject({
        status: 404,
        message: "PARENT_FOLDER_NOT_FOUND",
      } satisfies Partial<KnowledgeError>);
    });

    it("throws 409 when a sibling folder has the same name", async () => {
      mockTx.knowledgeFolder.findFirst.mockResolvedValue({ id: "dup" });

      await expect(
        createKnowledgeFolder({
          userId: "user-1",
          name: "Policies",
          parentId: null,
        }),
      ).rejects.toMatchObject({
        status: 409,
        message: "FOLDER_NAME_EXISTS",
      } satisfies Partial<KnowledgeError>);
    });
  });

  describe("updateKnowledgeFolder", () => {
    it("throws 404 when the folder does not exist", async () => {
      mockTx.knowledgeFolder.findUnique.mockResolvedValue(null);

      await expect(
        updateKnowledgeFolder({ id: "missing", userId: "user-1", name: "New" }),
      ).rejects.toMatchObject({
        status: 404,
        message: "FOLDER_NOT_FOUND",
      } satisfies Partial<KnowledgeError>);
    });

    it("throws 409 when moving a folder under itself or a descendant (cycle)", async () => {
      mockTx.knowledgeFolder.findUnique.mockResolvedValue({
        id: "f1",
        name: "Root",
        parentId: null,
      });
      mockTx.knowledgeFolder.findMany.mockResolvedValue([
        { id: "f1", parentId: null },
        { id: "f2", parentId: "f1" },
      ]);

      await expect(
        updateKnowledgeFolder({ id: "f1", userId: "user-1", parentId: "f2" }),
      ).rejects.toMatchObject({
        status: 409,
        message: "FOLDER_CYCLE_NOT_ALLOWED",
      } satisfies Partial<KnowledgeError>);
    });

    it("updates name/parent and writes an audit log", async () => {
      mockTx.knowledgeFolder.findUnique.mockResolvedValue({
        id: "f1",
        name: "Old",
        parentId: null,
      });
      mockTx.knowledgeFolder.findFirst.mockResolvedValue(null);
      mockTx.knowledgeFolder.update.mockResolvedValue({
        id: "f1",
        name: "New",
        parentId: null,
      });

      const updated = await updateKnowledgeFolder({
        id: "f1",
        userId: "user-1",
        name: "New",
      });

      expect(updated.name).toBe("New");
      expect(mockTx.auditLog.create).toHaveBeenCalledWith({
        data: {
          userId: "user-1",
          action: "knowledge:folder:update",
          entityType: "knowledge_folder",
          entityId: "f1",
          changes: { name: "New", parentId: null },
        },
      });
    });
  });

  describe("deleteKnowledgeFolder", () => {
    it("throws 404 when the folder does not exist", async () => {
      mockTx.knowledgeFolder.findUnique.mockResolvedValue(null);

      await expect(
        deleteKnowledgeFolder({ id: "missing", userId: "user-1" }),
      ).rejects.toMatchObject({
        status: 404,
        message: "FOLDER_NOT_FOUND",
      } satisfies Partial<KnowledgeError>);
    });

    it("throws 409 when the folder still has children or articles", async () => {
      mockTx.knowledgeFolder.findUnique.mockResolvedValue({
        id: "f1",
        name: "NonEmpty",
        parentId: null,
      });
      mockTx.knowledgeFolder.count.mockResolvedValue(0);
      mockTx.knowledgeArticle.count.mockResolvedValue(2);

      await expect(
        deleteKnowledgeFolder({ id: "f1", userId: "user-1" }),
      ).rejects.toMatchObject({
        status: 409,
        message: "FOLDER_NOT_EMPTY",
      } satisfies Partial<KnowledgeError>);
    });

    it("deletes an empty folder and writes an audit log", async () => {
      mockTx.knowledgeFolder.findUnique.mockResolvedValue({
        id: "f1",
        name: "Empty",
        parentId: null,
      });
      mockTx.knowledgeFolder.count.mockResolvedValue(0);
      mockTx.knowledgeArticle.count.mockResolvedValue(0);

      await deleteKnowledgeFolder({ id: "f1", userId: "user-1" });

      expect(mockTx.knowledgeFolder.delete).toHaveBeenCalledWith({
        where: { id: "f1" },
      });
      expect(mockTx.auditLog.create).toHaveBeenCalledWith({
        data: {
          userId: "user-1",
          action: "knowledge:folder:delete",
          entityType: "knowledge_folder",
          entityId: "f1",
          changes: { name: "Empty", parentId: null },
        },
      });
    });
  });

  describe("moveKnowledgeArticle", () => {
    it("throws 409 on optimistic concurrency conflict", async () => {
      mockTx.knowledgeArticle.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        moveKnowledgeArticle({
          id: "art-1",
          userId: "user-1",
          expectedVersion: 3,
          fromFolderId: "f1",
          toFolderId: "f2",
        }),
      ).rejects.toMatchObject({
        status: 409,
        message: "ARTICLE_MOVE_CONFLICT",
      } satisfies Partial<KnowledgeError>);
    });

    it("moves the article and writes an audit log when version matches", async () => {
      mockTx.knowledgeArticle.updateMany.mockResolvedValue({ count: 1 });

      await moveKnowledgeArticle({
        id: "art-1",
        userId: "user-1",
        expectedVersion: 3,
        fromFolderId: "f1",
        toFolderId: "f2",
      });

      expect(mockTx.knowledgeArticle.updateMany).toHaveBeenCalledWith({
        where: {
          id: "art-1",
          isArchived: false,
          version: 3,
          folderId: "f1",
        },
        data: { folderId: "f2" },
      });
      expect(mockTx.auditLog.create).toHaveBeenCalledWith({
        data: {
          userId: "user-1",
          action: "knowledge:move",
          entityType: "knowledge_article",
          entityId: "art-1",
          changes: { fromFolderId: "f1", toFolderId: "f2" },
        },
      });
    });
  });

  describe("acknowledgeKnowledgeArticle", () => {
    it("upserts the acknowledgement for the published version", async () => {
      const now = new Date("2026-12-10T10:00:00Z");
      mockPrisma.knowledgeAcknowledgement.upsert.mockResolvedValue({
        acknowledgedAt: now,
      });

      const res = await acknowledgeKnowledgeArticle({
        articleId: "art-1",
        version: 2,
        userId: "user-1",
      });

      expect(res).toEqual({ acknowledgedAt: now });
      expect(mockPrisma.knowledgeAcknowledgement.upsert).toHaveBeenCalledWith({
        where: {
          articleId_version_userId: {
            articleId: "art-1",
            version: 2,
            userId: "user-1",
          },
        },
        create: { articleId: "art-1", version: 2, userId: "user-1" },
        update: {},
        select: { acknowledgedAt: true },
      });
    });
  });
});
