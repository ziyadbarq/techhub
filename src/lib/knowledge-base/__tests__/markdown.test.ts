import { describe, expect, it } from "vitest";

import {
  importMarkdown,
  looksLikeMarkdown,
  parseProperties,
  parseTable,
} from "../markdown";

const DOC = `---
title: "Preview Rail"
description: "A navigation rail with a floating preview."
category: "Components"
updatedAt: "2026-11-28"
documentation: "https://beui.dev/components/motion/preview-rail"
---

# Preview Rail

> A navigation rail with a floating preview.

## Install

\`\`\`bash
npx shadcn@latest add @beui/preview-rail
\`\`\`

## Usage

\`\`\`tsx
export const items = [
  { id: "a" },

  { id: "b" },
];
\`\`\`

### PreviewRail

| Prop | Type | Required |
| --- | --- | --- |
| \`items\` | \`Item[]\` | Yes |
| \`orientation\` | \`"horizontal" \\| "vertical"\` | No |

Preview Rail is a compact rail
built with Motion.

- one
- two
  continued

1. first
2. second

---

**FAQ?**
`;

describe("importMarkdown", () => {
  const result = importMarkdown(DOC);
  const types = result.blocks.map((b) => b.type);

  it("takes the title and summary from the front matter", () => {
    expect(result.title).toBe("Preview Rail");
    expect(result.summary).toBe("A navigation rail with a floating preview.");
  });

  it("keeps the other front matter as properties, first", () => {
    expect(result.blocks[0]).toEqual({
      type: "properties",
      text: "category: Components\nupdatedAt: 2026-11-28\ndocumentation: https://beui.dev/components/motion/preview-rail",
    });
  });

  it("drops the heading and quote that repeat the title and description", () => {
    expect(result.blocks.some((b) => b.text === "Preview Rail")).toBe(false);
    expect(types).not.toContain("quote");
  });

  it("keeps each code fence whole, blank lines included, with its language", () => {
    const code = result.blocks.filter((b) => b.type === "code");
    expect(code.map((b) => b.lang)).toEqual(["bash", "tsx"]);
    expect(code[1].text).toBe(
      'export const items = [\n  { id: "a" },\n\n  { id: "b" },\n];',
    );
  });

  it("keeps a table as one block, escaped pipes included", () => {
    const table = result.blocks.find((b) => b.type === "table")!;
    const parsed = parseTable(table.text);
    expect(parsed.head).toEqual(["Prop", "Type", "Required"]);
    expect(parsed.rows[1][1]).toBe('`"horizontal" | "vertical"`');
  });

  it("maps headings, joins paragraph lines and list continuations", () => {
    expect(types).toEqual([
      "properties",
      "heading",
      "code",
      "heading",
      "code",
      "subheading",
      "table",
      "paragraph",
      "bullet",
      "bullet",
      "numbered",
      "numbered",
      "divider",
      "minorheading",
    ]);
    expect(result.blocks.find((b) => b.type === "paragraph")!.text).toBe(
      "Preview Rail is a compact rail built with Motion.",
    );
    expect(result.blocks.filter((b) => b.type === "bullet")[1].text).toBe(
      "two continued",
    );
  });

  it("keeps three heading levels: ##, ### and #### or a bold line alone", () => {
    const doc = importMarkdown(
      "## Guide\n\n### FAQ\n\n**Can I control it?**\n\nYes.\n\n#### Detail\n\nText with **bold** inside.\n",
    );
    expect(doc.blocks.map((b) => [b.type, b.text])).toEqual([
      ["heading", "Guide"],
      ["subheading", "FAQ"],
      ["minorheading", "Can I control it?"],
      ["paragraph", "Yes."],
      ["minorheading", "Detail"],
      ["paragraph", "Text with **bold** inside."],
    ]);
  });

  it("uses the first # heading as the title when there is no front matter", () => {
    const plain = importMarkdown("# Onboarding\n\nWelcome.\n\n## Day one\n");
    expect(plain.title).toBe("Onboarding");
    expect(plain.blocks.map((b) => b.type)).toEqual(["paragraph", "heading"]);
  });
});

describe("looksLikeMarkdown", () => {
  it("spots front matter, fences, tables and headings", () => {
    expect(looksLikeMarkdown(DOC)).toBe(true);
    expect(looksLikeMarkdown("```\ncode\n```")).toBe(true);
    expect(looksLikeMarkdown("| a | b |\n| --- | --- |\n| 1 | 2 |")).toBe(true);
    expect(looksLikeMarkdown("## Title\ntext")).toBe(true);
  });
  it("leaves Word or email text to the line splitter", () => {
    expect(looksLikeMarkdown("Dear team,\nPlease review.\n- item")).toBe(false);
  });
});

describe("parseProperties", () => {
  it("reads key: value lines, URLs included", () => {
    expect(parseProperties("license: MIT\nsite: https://x.dev/a\nbad")).toEqual(
      [
        { key: "license", value: "MIT" },
        { key: "site", value: "https://x.dev/a" },
      ],
    );
  });
});

describe("looksLikeMarkdown on a pasted Word table", () => {
  it("does not take a lone # column header for a heading", () => {
    expect(
      looksLikeMarkdown("4.1. Board\n#\nResponsibilities\n1\nAllocate budget."),
    ).toBe(false);
  });
});
