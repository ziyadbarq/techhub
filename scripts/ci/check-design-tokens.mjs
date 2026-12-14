#!/usr/bin/env node
/**
 * Design-System Token Guardrail
 *
 * Prevents design-system drift by failing when source files introduce:
 * 1. Arbitrary hex Tailwind utility classes (e.g. `bg-[#111a2b]`, `text-[#477fba]`)
 * 2. Raw Tailwind neutral palette classes (`gray-*`, `slate-*`, `zinc-*`, `neutral-*`, `stone-*`)
 * 3. Retired Flowbit CSS custom properties or `.flowbit-*` helper classes
 *
 * Use semantic OKLCH tokens from `src/app/globals.css` (`bg-card`, `bg-muted`,
 * `text-foreground`, `text-muted-foreground`, `border-border`, `bg-header`, etc.)
 * and status helpers from `src/lib/utils/status-colors.ts`.
 *
 * Usage: node scripts/ci/check-design-tokens.mjs
 * Runs as part of `npm run validate`.
 */

import { promises as fs } from "node:fs";
import { join, relative } from "node:path";

const SRC_DIR = "src";
const SCAN_EXTENSIONS = new Set([".ts", ".tsx", ".css"]);

// Relative path from repo root -> justification for exemption.
// Keep this map EMPTY unless an external canvas/SVG library genuinely requires it.
const ALLOWLIST = new Map([]);

const RULES = [
  {
    name: "arbitrary-hex-class",
    pattern:
      /\b(?:bg|text|border|ring|fill|stroke|from|to|via|shadow|outline|decoration|accent|caret)-\[#[0-9a-fA-F]{3,8}\b/,
    hint: "Use semantic tokens from src/app/globals.css (e.g. bg-card, text-info, border-border) instead of arbitrary hex Tailwind classes.",
  },
  {
    name: "raw-neutral-palette",
    pattern:
      /\b(?:bg|text|border|ring|divide|from|to|via|placeholder|fill|stroke)-(?:gray|slate|zinc|neutral|stone)-[0-9]{2,3}\b/,
    hint: "Use semantic surface/text tokens (bg-muted, bg-card, text-foreground, text-muted-foreground, border-border, bg-header) instead of raw neutral palettes.",
  },
  {
    name: "retired-flowbit-token",
    pattern:
      /--color-(?:canvas|ink|ink-deep|charcoal|slate|steel|stone|hairline|hairline-soft|hairline-strong|surface-soft|surface-flowbit|surface-yellow|surface-pricing-featured|brand-blue|blue-450|blue-pressed|brand-coral|coral-light|coral-dark|brand-rose|rose-light|brand-pink|brand-teal|teal-light|moss-dark|brand-orange-light|brand-red|brand-red-dark|brand-yellow-deep|yellow-light|yellow-dark|sky-light|mint-light|blush-light|lemon-light|sand-light|lilac-light|on-primary|on-ink|success-accent|flowbit-muted)\b|--shadow-[1-4]\b|\bflowbit-(?:skeleton|busy-region)\b/,
    hint: "Flowbit tokens/classes are retired; use core semantic OKLCH tokens from src/app/globals.css.",
  },
];

function hasScanExtension(name) {
  for (const ext of SCAN_EXTENSIONS) {
    if (name.endsWith(ext)) return true;
  }
  return false;
}

async function collectFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "generated" || entry.name === "__tests__") continue;
      results.push(...(await collectFiles(full)));
    } else if (
      entry.isFile() &&
      hasScanExtension(entry.name) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      results.push(full);
    }
  }
  return results.sort();
}

async function main() {
  const files = await collectFiles(SRC_DIR);
  const violations = [];

  for (const fullPath of files) {
    const relPath = relative(".", fullPath).replace(/\\/g, "/");
    if (ALLOWLIST.has(relPath)) continue;

    const source = await fs.readFile(fullPath, "utf-8");
    const lines = source.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const rule of RULES) {
        const match = rule.pattern.exec(line);
        if (match) {
          violations.push({
            file: relPath,
            line: i + 1,
            rule: rule.name,
            token: match[0],
            hint: rule.hint,
          });
        }
      }
    }
  }

  if (violations.length > 0) {
    console.error(
      `\n❌ ${violations.length} design-system token violation(s) found:\n`,
    );
    for (const v of violations) {
      console.error(`   ${v.file}:${v.line} [${v.rule}] "${v.token}"`);
    }
    const hints = new Set(violations.map((v) => v.hint));
    console.error("");
    for (const hint of hints) {
      console.error(`   Hint: ${hint}`);
    }
    console.error("");
    process.exit(1);
  }

  console.log(`✅ Design tokens OK (${files.length} files scanned)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
