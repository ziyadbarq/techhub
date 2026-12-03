import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const generatedDirectory = path.resolve(
  scriptDirectory,
  "../../src/generated/prisma",
);

async function normalizeDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        await normalizeDirectory(entryPath);
        return;
      }

      if (!entry.isFile() || !entry.name.endsWith(".ts")) return;

      const content = await readFile(entryPath, "utf8");
      const normalized = content.replace(/[ \t]+(?=\r?$)/gm, "");

      if (normalized !== content) {
        await writeFile(entryPath, normalized, "utf8");
      }
    }),
  );
}

await normalizeDirectory(generatedDirectory);
