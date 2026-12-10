import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireKnowledgeAccess,
  mockRequireKnowledgeArticle,
  mockRequireClassification,
  mockHasPermission,
  mockHasGlobalKnowledgeManage,
  mockIsKnowledgeFolderOwner,
  mockRequireFolderManageAccess,
  mockRequireArticleManageAccess,
  mockRequireKnowledgeFolder,
  mockCreateKnowledgeFolder,
  mockUpdateKnowledgeFolder,
  mockDeleteKnowledgeFolder,
  mockMoveKnowledgeArticle,
  mockAcknowledgeKnowledgeArticle,
  mockFindKnowledgeArticleRecord,
} = vi.hoisted(() => ({
  mockRequireKnowledgeAccess: vi.fn(),
  mockRequireKnowledgeArticle: vi.fn(),
  mockRequireClassification: vi.fn(),
  mockHasPermission: vi.fn(),
  mockHasGlobalKnowledgeManage: vi.fn(),
  mockIsKnowledgeFolderOwner: vi.fn(),
  mockRequireFolderManageAccess: vi.fn(),
  mockRequireArticleManageAccess: vi.fn(),
  mockRequireKnowledgeFolder: vi.fn(),
  mockCreateKnowledgeFolder: vi.fn(),
  mockUpdateKnowledgeFolder: vi.fn(),
  mockDeleteKnowledgeFolder: vi.fn(),
  mockMoveKnowledgeArticle: vi.fn(),
  mockAcknowledgeKnowledgeArticle: vi.fn(),
  mockFindKnowledgeArticleRecord: vi.fn(),
}));

vi.mock("@/lib/permissions/server", () => ({
  hasPermission: mockHasPermission,
}));
vi.mock("@/lib/knowledge-base/access", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireKnowledgeAccess: mockRequireKnowledgeAccess,
    requireKnowledgeArticle: mockRequireKnowledgeArticle,
    requireClassification: mockRequireClassification,
  };
});
vi.mock("@/lib/knowledge-base/folder-owners", () => ({
  hasGlobalKnowledgeManage: mockHasGlobalKnowledgeManage,
  isKnowledgeFolderOwner: mockIsKnowledgeFolderOwner,
  isOwnerOfFolderOrAncestor: vi.fn(() => false),
  requireFolderManageAccess: mockRequireFolderManageAccess,
  requireArticleManageAccess: mockRequireArticleManageAccess,
}));
vi.mock("@/lib/knowledge-base/folders", () => ({
  requireKnowledgeFolder: mockRequireKnowledgeFolder,
}));
vi.mock("@/interface-adapters/commands/knowledge-base.command", () => ({
  createKnowledgeFolder: mockCreateKnowledgeFolder,
  updateKnowledgeFolder: mockUpdateKnowledgeFolder,
  deleteKnowledgeFolder: mockDeleteKnowledgeFolder,
  moveKnowledgeArticle: mockMoveKnowledgeArticle,
  acknowledgeKnowledgeArticle: mockAcknowledgeKnowledgeArticle,
}));
vi.mock("@/interface-adapters/queries/knowledge-article.query", () => ({
  findKnowledgeArticleRecord: mockFindKnowledgeArticleRecord,
  listKnowledgeFoldersTree: vi.fn(async () => []),
  listUsersByIdsForKnowledge: vi.fn(async () => []),
}));

import { POST as createFolderPost } from "../folders/route";
import {
  DELETE as deleteFolderDelete,
  PATCH as updateFolderPatch,
} from "../folders/[id]/route";
import { PATCH as moveArticlePatch } from "../[id]/move/route";
import { POST as acknowledgePost } from "../[id]/acknowledge/route";

describe("knowledge-base API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireKnowledgeAccess.mockResolvedValue("user-1");
    mockHasPermission.mockResolvedValue(true);
    mockHasGlobalKnowledgeManage.mockResolvedValue(true);
    mockRequireFolderManageAccess.mockResolvedValue(undefined);
    mockRequireArticleManageAccess.mockResolvedValue(undefined);
    mockRequireClassification.mockResolvedValue(undefined);
    mockRequireKnowledgeFolder.mockResolvedValue(undefined);
  });

  it("POST /api/knowledge-base/folders creates a folder and returns 201", async () => {
    mockCreateKnowledgeFolder.mockResolvedValue({
      id: "folder-1",
      name: "Runbooks",
      parentId: null,
    });

    const req = new NextRequest("http://localhost/api/knowledge-base/folders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Runbooks", parentId: null }),
    });

    const res = await createFolderPost(req);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      folder: { id: "folder-1", name: "Runbooks", parentId: null },
    });
  });

  it("PATCH /api/knowledge-base/folders/[id] updates a folder", async () => {
    mockUpdateKnowledgeFolder.mockResolvedValue({
      id: "folder-1",
      name: "Renamed",
      parentId: null,
    });

    const req = new NextRequest(
      "http://localhost/api/knowledge-base/folders/folder-1",
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Renamed" }),
      },
    );

    const res = await updateFolderPatch(req, {
      params: Promise.resolve({ id: "folder-1" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      folder: { id: "folder-1", name: "Renamed", parentId: null },
    });
  });

  it("DELETE /api/knowledge-base/folders/[id] deletes a folder", async () => {
    mockDeleteKnowledgeFolder.mockResolvedValue(undefined);

    const req = new NextRequest(
      "http://localhost/api/knowledge-base/folders/folder-1",
      { method: "DELETE" },
    );

    const res = await deleteFolderDelete(req, {
      params: Promise.resolve({ id: "folder-1" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockDeleteKnowledgeFolder).toHaveBeenCalledWith({
      id: "folder-1",
      userId: "user-1",
    });
  });

  it("PATCH /api/knowledge-base/[id]/move returns 404 when article is missing", async () => {
    mockFindKnowledgeArticleRecord.mockResolvedValue(null);

    const req = new NextRequest(
      "http://localhost/api/knowledge-base/art-1/move",
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folderId: null, expectedVersion: 1 }),
      },
    );

    const res = await moveArticlePatch(req, {
      params: Promise.resolve({ id: "art-1" }),
    });
    expect(res.status).toBe(404);
    expect(mockMoveKnowledgeArticle).not.toHaveBeenCalled();
  });

  it("POST /api/knowledge-base/[id]/acknowledge records agreement when agree is true", async () => {
    const ackAt = new Date("2026-12-10T12:00:00Z");
    mockRequireKnowledgeArticle.mockResolvedValue({
      article: { id: "art-1", publishedVersion: 2 },
      revision: { version: 2, requiresAcknowledgement: true },
      userId: "user-1",
    });
    mockAcknowledgeKnowledgeArticle.mockResolvedValue({
      acknowledgedAt: ackAt,
    });

    const req = new NextRequest(
      "http://localhost/api/knowledge-base/art-1/acknowledge",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ agree: true }),
      },
    );

    const res = await acknowledgePost(req, {
      params: Promise.resolve({ id: "art-1" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      version: 2,
      acknowledgedAt: ackAt.toISOString(),
    });
  });

  it("POST /api/knowledge-base/[id]/acknowledge rejects missing agree confirmation", async () => {
    mockRequireKnowledgeArticle.mockResolvedValue({
      article: { id: "art-1", publishedVersion: 2 },
      revision: { version: 2, requiresAcknowledgement: true },
      userId: "user-1",
    });

    const req = new NextRequest(
      "http://localhost/api/knowledge-base/art-1/acknowledge",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      },
    );

    const res = await acknowledgePost(req, {
      params: Promise.resolve({ id: "art-1" }),
    });
    expect(res.status).toBe(400);
    expect(mockAcknowledgeKnowledgeArticle).not.toHaveBeenCalled();
  });
});
