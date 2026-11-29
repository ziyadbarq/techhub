/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";

import { htmlHasStructure, importHtml } from "../html-import";
import { parseTable } from "../markdown";

// The shape a Word document takes on an intranet page: a table of
// contents of in-page links, numbered headings, and tables whose cells
// hold paragraphs and Word-style list lines.
const PAGE = `
<p class="MsoTocHeading"><b>Table of Content</b></p>
<p class="MsoToc1"><a href="#_Toc155702221">Document Change Control</a></p>
<p class="MsoToc1"><a href="#_Toc155702222">Introduction</a></p>
<p>&nbsp;</p>
<h2><span>1.&nbsp;&nbsp;</span>Document Change Control</h2>
<p>The following is the document control for revisions to this document.</p>
<table class="MsoTableGrid">
  <tr><td><p><b>Document Name:</b></p></td><td><p>Cyber Security Roles and Responsibilities</p></td></tr>
  <tr><td><p><b>Document Code:</b></p></td><td><p>CS 1005</p></td></tr>
</table>
<h2>2.&nbsp;&nbsp; <a href="#_%D8%A7%D9%84%D8%A3%D9%87%D8%AF%D8%A7%D9%81">Introduction</a></h2>
<p>This document has been developed to define the responsibilities.</p>
<h3>4.1.&nbsp;&nbsp;&nbsp;&nbsp;\tBoard of Directors</h3>
<table>
  <tr><td><p>#</p></td><td><p>Responsibilities</p></td></tr>
  <tr><td><p>1&nbsp;</p></td><td><p>Allocate adequate budget for cyber security function.</p></td></tr>
  <tr><td><p>4</p></td><td>
    <p>Approving, communicating, supporting and monitoring:</p>
    <p class="MsoListParagraph">·&nbsp;&nbsp; Cyber security governance.</p>
    <p class="MsoListParagraph">·&nbsp;&nbsp; Cyber security strategy | roadmap.</p>
  </td></tr>
</table>
<p>See the <a href="https://sama.gov.sa/en">SAMA framework</a> and <strong>comply</strong>.</p>
<ul><li>Adhere to policies.<ul><li>Nested item.</li></ul></li></ul>
<script>alert(1)</script>
<img src="x" onerror="alert(1)">
`;

describe("importHtml", () => {
  const result = importHtml(PAGE);
  const types = result.blocks.map((b) => b.type);

  it("drops the table of contents and empty paragraphs", () => {
    expect(result.blocks.some((b) => /Table of Content/i.test(b.text))).toBe(
      false,
    );
    expect(result.blocks[0]).toEqual({
      type: "heading",
      text: "1. Document Change Control",
    });
  });

  it("keeps headings with their numbers, in-page links as plain text", () => {
    expect(
      result.blocks.filter((b) => b.type !== "paragraph" && b.type !== "table"),
    ).toContainEqual({ type: "heading", text: "2. Introduction" });
    expect(result.blocks).toContainEqual({
      type: "subheading",
      text: "4.1. Board of Directors",
    });
  });

  it("turns tables into real tables, lines inside a cell kept", () => {
    const tables = result.blocks.filter((b) => b.type === "table");
    expect(tables).toHaveLength(2);
    const control = parseTable(tables[0].text);
    expect(control.head).toEqual([
      "**Document Name:**",
      "Cyber Security Roles and Responsibilities",
    ]);
    const board = parseTable(tables[1].text);
    expect(board.head).toEqual(["#", "Responsibilities"]);
    expect(board.rows[0]).toEqual([
      "1",
      "Allocate adequate budget for cyber security function.",
    ]);
    expect(board.rows[1][1]).toBe(
      "Approving, communicating, supporting and monitoring:<br>• Cyber security governance.<br>• Cyber security strategy | roadmap.",
    );
  });

  it("keeps bold and external links as text, lists as list blocks", () => {
    expect(result.blocks).toContainEqual({
      type: "paragraph",
      text: "See the [SAMA framework](https://sama.gov.sa/en) and **comply**.",
    });
    expect(result.blocks.slice(-2)).toEqual([
      { type: "bullet", text: "Adhere to policies." },
      { type: "bullet", text: "Nested item." },
    ]);
  });

  it("never keeps scripts, images or markup", () => {
    expect(JSON.stringify(result.blocks)).not.toMatch(
      /alert|<script|<img|onerror/,
    );
    expect(types).not.toContain("code");
  });
});

describe("htmlHasStructure", () => {
  it("is true for tables, headings and lists only", () => {
    expect(htmlHasStructure("<table><tr><td>a</td></tr></table>")).toBe(true);
    expect(htmlHasStructure("<h2>a</h2>")).toBe(true);
    expect(htmlHasStructure("<p>Hello</p><p>there</p>")).toBe(false);
  });
});
