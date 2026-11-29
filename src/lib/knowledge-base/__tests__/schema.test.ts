import { describe, expect, it } from "vitest";
import {
  blocksToText,
  createKnowledgeFolderSchema,
  editKnowledgeFolderSchema,
  moveKnowledgeArticleSchema,
  createKnowledgeSchema,
  editKnowledgeSchema,
  knowledgeBlocksSchema,
  MAX_KNOWLEDGE_BLOCK_TEXT,
  MAX_KNOWLEDGE_BLOCKS,
  pdfMetadataSchema,
} from "../schema";

const good = {
  title: "Information Security Policy",
  summary: "Rules for handling company information.",
  category: "CYBERSECURITY",
  classification: "RESTRICTED",
  requiresAcknowledgement: true,
} as const;

describe("Knowledge Base document validation", () => {
  it("accepts structured knowledge without HTML interpretation", () => {
    const blocks = [
      { id: "h1", type: "heading", text: "Policy overview" },
      { id: "p1", type: "paragraph", text: "<script>alert('x')</script>" },
    ];
    const parsed = createKnowledgeSchema.parse({
      ...good,
      sourceType: "EDITOR",
      blocks,
    });
    expect(parsed.blocks[1].text).toContain("<script>");
    // Text is persisted in typed blocks; consumers render as escaped React text.
    expect(blocksToText(parsed.blocks)).toContain("Policy overview");
  });

  it("rejects unsupported block types and excessive content", () => {
    expect(() =>
      knowledgeBlocksSchema.parse([{ id: "p", type: "html", text: "X" }]),
    ).toThrow();
    expect(() =>
      knowledgeBlocksSchema.parse([
        {
          id: "p",
          type: "paragraph",
          text: "x".repeat(MAX_KNOWLEDGE_BLOCK_TEXT + 1),
        },
      ]),
    ).toThrow();
    expect(() => knowledgeBlocksSchema.parse([])).toThrow();
    expect(() =>
      knowledgeBlocksSchema.parse(
        Array.from({ length: MAX_KNOWLEDGE_BLOCKS + 1 }, (_, i) => ({
          id: `b${i}`,
          type: "paragraph",
          text: "x",
        })),
      ),
    ).toThrow();
  });

  it("accepts long articles, code, tables, dividers and properties", () => {
    const blocks = [
      ...Array.from({ length: 400 }, (_, i) => ({
        id: `p${i}`,
        type: "paragraph" as const,
        text: "Line",
      })),
      { id: "c", type: "code" as const, text: "x".repeat(20000), lang: "tsx" },
      { id: "t", type: "table" as const, text: "| a |\n| --- |\n| 1 |" },
      { id: "d", type: "divider" as const, text: "" },
      { id: "m", type: "properties" as const, text: "license: MIT" },
    ];
    expect(knowledgeBlocksSchema.parse(blocks)).toHaveLength(404);
  });

  it("rejects unknown classifications", () => {
    expect(() =>
      pdfMetadataSchema.parse({ ...good, classification: "PUBLIC" }),
    ).toThrow();
  });

  it("validates folder names and document moves", () => {
    expect(createKnowledgeFolderSchema.parse({ name: "  Security  " })).toEqual(
      { name: "Security", parentId: null },
    );
    expect(() => createKnowledgeFolderSchema.parse({ name: " " })).toThrow();
    expect(() => editKnowledgeFolderSchema.parse({})).toThrow();
    expect(editKnowledgeFolderSchema.parse({ parentId: null }).parentId).toBe(
      null,
    );
    expect(
      moveKnowledgeArticleSchema.parse({ folderId: null, expectedVersion: 2 })
        .folderId,
    ).toBe(null);
    expect(() =>
      moveKnowledgeArticleSchema.parse({ folderId: "x", expectedVersion: 0 }),
    ).toThrow();
  });

  it("uses optimistic version checks for editing", () => {
    expect(() =>
      editKnowledgeSchema.parse({ ...good, expectedVersion: 0, blocks: [] }),
    ).toThrow();
    expect(
      editKnowledgeSchema.parse({
        ...good,
        expectedVersion: 4,
        blocks: [{ id: "p", type: "paragraph", text: "Current policy" }],
      }).expectedVersion,
    ).toBe(4);
  });
});
