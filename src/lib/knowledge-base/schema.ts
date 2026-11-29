import { z } from "zod";

// Block editor: typed text only. Never persist or render arbitrary HTML.
// - code: `text` is the code, `lang` its language.
// - table: `text` is a Markdown pipe table (header, separator, rows).
// - divider: a horizontal rule; `text` is empty.
// - minorheading: a third heading level (#### or a bold line on its own,
//   such as a question in an FAQ).
// - properties: "key: value" lines (a Markdown file's front matter), shown
//   beside the article rather than in it.
export const BLOCK_TYPES = [
  "paragraph",
  "heading",
  "subheading",
  "minorheading",
  "bullet",
  "numbered",
  "quote",
  "code",
  "table",
  "divider",
  "properties",
] as const;
/** Generous limits: a long guide or a pasted reference page fits. */
export const MAX_KNOWLEDGE_BLOCKS = 5000;
export const MAX_KNOWLEDGE_BLOCK_TEXT = 100000;
export const knowledgeBlockSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(BLOCK_TYPES),
  text: z.string().max(MAX_KNOWLEDGE_BLOCK_TEXT),
  lang: z.string().trim().max(40).optional(),
});
export const knowledgeBlocksSchema = z
  .array(knowledgeBlockSchema)
  .min(1)
  .max(MAX_KNOWLEDGE_BLOCKS);
export type KnowledgeBlock = z.infer<typeof knowledgeBlockSchema>;

export const KNOWLEDGE_CATEGORIES = [
  "GENERAL",
  "CYBERSECURITY",
  "IT_OPERATIONS",
  "GOVERNANCE",
  "HUMAN_RESOURCES",
  "POLICIES",
  "PROCEDURES",
  "GUIDES",
] as const;

export const knowledgeFolderIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .nullable();
export const createKnowledgeFolderSchema = z.object({
  name: z.string().trim().min(1).max(80),
  parentId: knowledgeFolderIdSchema.default(null),
});
export const editKnowledgeFolderSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    parentId: knowledgeFolderIdSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.parentId !== undefined, {
    message: "FOLDER_CHANGE_REQUIRED",
  });
export const moveKnowledgeArticleSchema = z.object({
  folderId: knowledgeFolderIdSchema,
  expectedVersion: z.number().int().positive(),
});

const metadata = z.object({
  title: z.string().trim().min(4).max(200),
  summary: z.string().trim().max(1500).default(""),
  // Not shown in the UI any more (folders organize documents). Kept so
  // older clients still validate; omitted means "keep" on edit, GENERAL on create.
  category: z.enum(KNOWLEDGE_CATEGORIES).optional(),
  classification: z.enum(["INTERNAL", "RESTRICTED"]),
  requiresAcknowledgement: z.boolean().default(false),
  folderId: knowledgeFolderIdSchema.optional(),
});

export const createKnowledgeSchema = metadata.extend({
  sourceType: z.literal("EDITOR"),
  blocks: knowledgeBlocksSchema,
});

export const editKnowledgeSchema = metadata.extend({
  expectedVersion: z.number().int().positive(),
  blocks: knowledgeBlocksSchema.optional(),
});

export const pdfMetadataSchema = metadata.extend({
  expectedVersion: z.number().int().positive().optional(),
});

export const knowledgeActionSchema = z.object({
  action: z.enum(["publish", "archive"]),
  expectedVersion: z.number().int().positive(),
});

export type KnowledgeInput = z.infer<typeof createKnowledgeSchema>;
export type KnowledgeEditInput = z.infer<typeof editKnowledgeSchema>;
export type PdfMetadataInput = z.infer<typeof pdfMetadataSchema>;

export function blocksToText(blocks: KnowledgeBlock[]): string {
  return blocks
    .filter((block) => block.type !== "divider")
    .map((block) => block.text)
    .join("\n")
    .slice(0, 500000);
}

export function parseBlocks(input: unknown): KnowledgeBlock[] {
  return knowledgeBlocksSchema.parse(input);
}
