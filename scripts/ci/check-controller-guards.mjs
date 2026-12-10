#!/usr/bin/env node
/**
 * Controller Guard Enforcement
 *
 * Fails when an exported server action in src/interface-adapters/controllers/
 * has no authorization call. Controllers are the real security boundary:
 * proxy.ts only checks session-cookie presence, and API routes bypass the
 * dashboard template's session validation entirely, so every exported action
 * must open with requirePermission / requireAuth / requireFeature (or a
 * session-derived guard).
 *
 * Usage: node scripts/ci/check-controller-guards.mjs
 * Runs as part of `npm run validate` and the CI validate stage.
 */

import { promises as fs } from "node:fs";
import { join, relative, basename } from "node:path";

const CONTROLLERS_DIR = "src/interface-adapters/controllers";

// Calls that count as an authorization guard when they appear in a function body
const GUARD_PATTERN =
  /\b(requirePermission|requireAuth|requireFeatureAndPermission|requireSession|requireScheduleManagementAccess|getSession|getCurrentUserId|hasPermission)\s*\(/;

// function name (or file:function) → reason it is exempt from the guard rule.
// Keep this list SHORT and justified; new exemptions need a review.
const ALLOWLIST = new Map([
  // First-run setup actions that run before any user exists; guarded by zero-user/state checks internally
  [
    "setup.controller.ts:checkFirstAdminAction",
    "first-run setup check, no users exist yet",
  ],
  [
    "setup.controller.ts:createFirstAdminAction",
    "first-run admin creation, guarded by zero-user check",
  ],
  [
    "setup.controller.ts:checkSetupStatusAction",
    "first-run setup status check, no users exist yet",
  ],
  [
    "setup.controller.ts:checkSystemHealthStatusAction",
    "public overall health status only (flags, no details); callers needing details go through checkSystemHealthAction with USERS_MANAGE",
  ],
  [
    "setup.controller.ts:runSetupSeedAction",
    "first-run setup seed, guarded by zero-user check",
  ],
  // Two-factor actions run mid-login, before a full session exists
  ["two-factor.controller.ts:*", "mid-login 2FA flow, pre-session by design"],
]);

function isAllowed(relFile, fn) {
  const base = basename(relFile);
  return (
    ALLOWLIST.has(`${relFile}:${fn}`) ||
    ALLOWLIST.has(`${base}:${fn}`) ||
    ALLOWLIST.has(`${relFile}:*`) ||
    ALLOWLIST.has(`${base}:*`) ||
    ALLOWLIST.has(fn)
  );
}

async function collectControllerFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      results.push(...(await collectControllerFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith(".controller.ts")) {
      results.push(full);
    }
  }
  return results.sort();
}

async function main() {
  const files = await collectControllerFiles(CONTROLLERS_DIR);

  const violations = [];
  const orderingViolations = [];

  for (const fullPath of files) {
    const relFile = relative(CONTROLLERS_DIR, fullPath);
    const source = await fs.readFile(fullPath, "utf-8");
    if (!source.includes('"use server"')) continue;

    // Match both exported async functions and exported async arrow functions
    const exportRegex =
      /export\s+(?:async\s+function\s+(\w+)|const\s+(\w+)\s*=\s*async\s*(?:\(|[a-zA-Z0-9_]+\s*=>))/g;
    const matches = [...source.matchAll(exportRegex)];

    for (let i = 0; i < matches.length; i++) {
      const fnName = matches[i][1] || matches[i][2];
      const start = matches[i].index;
      const end =
        i + 1 < matches.length ? matches[i + 1].index : source.length;
      const body = source.slice(start, end);

      if (!GUARD_PATTERN.test(body) && !isAllowed(relFile, fnName)) {
        violations.push(`${relFile} → ${fnName}`);
      }

      // Enforce CLAUDE.md rule: requireFeature() must run before requirePermission()
      const featureIdx = body.search(/\brequireFeature\s*\(/);
      const permIdx = body.search(/\brequirePermission\s*\(/);
      if (featureIdx !== -1 && permIdx !== -1 && permIdx < featureIdx) {
        orderingViolations.push(`${relFile} → ${fnName}`);
      }
    }
  }

  if (violations.length > 0 || orderingViolations.length > 0) {
    if (violations.length > 0) {
      console.error(
        `\n❌ ${violations.length} exported server action(s) without an authorization guard:\n`,
      );
      for (const v of violations) console.error(`   ${v}`);
      console.error(
        "\nEvery exported controller action must call requirePermission / requireAuth / session check.",
      );
      console.error(
        "If an action is intentionally unauthenticated, add it to the ALLOWLIST in scripts/ci/check-controller-guards.mjs with a justification.\n",
      );
    }
    if (orderingViolations.length > 0) {
      console.error(
        `\n❌ ${orderingViolations.length} server action(s) call requirePermission() before requireFeature():\n`,
      );
      for (const v of orderingViolations) console.error(`   ${v}`);
      console.error(
        "\nFeature flag checks must run BEFORE permission checks.\n",
      );
    }
    process.exit(1);
  }

  console.log(`✅ Controller guards OK (${files.length} controllers scanned)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
