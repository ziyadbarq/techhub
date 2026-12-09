import { URL } from "node:url";

import { prisma, pool } from "../../src/infrastructure/database/prisma/client";
import { PrismaDemoDataCleanupRepository } from "../../src/infrastructure/repositories/prisma-demo-data-cleanup.repository";

function getDatabaseTarget(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is required. Load the target database credentials in the environment before running this script.",
    );
  }

  const url = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(
      `DATABASE_URL must use postgres:// or postgresql://; received ${url.protocol}`,
    );
  }
  if (!url.hostname || url.pathname === "/") {
    throw new Error("DATABASE_URL must include a database host and name");
  }

  return `${url.hostname}:${url.port || "5432"}${decodeURIComponent(url.pathname)}`;
}

function parseArguments(): { apply: boolean } {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const supported = new Set(["--apply"]);
  const unknown = args.filter((arg) => !supported.has(arg));

  if (unknown.length > 0) {
    throw new Error(`Unknown argument(s): ${unknown.join(", ")}`);
  }

  return { apply };
}

async function main() {
  const { apply } = parseArguments();
  const target = getDatabaseTarget();
  const repository = new PrismaDemoDataCleanupRepository(prisma);

  console.log(`Database target: ${target}`);
  const preview = await repository.preview();

  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN"}`);
  console.log(
    `Exact demo matches: ${preview.matchedPersonEmails.length}/${preview.totalConfiguredPersons} persons, ${preview.matchedAssetTags.length}/${preview.totalConfiguredAssets} assets`,
  );
  console.log("Demo person emails:", preview.matchedPersonEmails);
  console.log("Demo asset tags:", preview.matchedAssetTags);

  if (preview.protectedPersonEmails.length > 0) {
    console.log(
      "Protected person candidates (will not be deleted):",
      preview.protectedPersonEmails,
    );
  }
  if (preview.protectedAssetTags.length > 0) {
    console.log(
      "Protected asset candidates (will not be deleted):",
      preview.protectedAssetTags,
    );
  }

  console.log("Planned cleanup:", preview.counts);

  if (!apply) {
    if (preview.blockers.length > 0) {
      console.log("Unexpected blockers detected:", preview.blockers);
    }
    console.log(
      "Dry run only. After reviewing the target and planned counts, run with --apply.",
    );
    return;
  }

  await repository.execute();
  console.log("Demo data cleanup completed successfully.");
}

main()
  .catch((error: unknown) => {
    console.error(
      "Demo data cleanup failed:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
