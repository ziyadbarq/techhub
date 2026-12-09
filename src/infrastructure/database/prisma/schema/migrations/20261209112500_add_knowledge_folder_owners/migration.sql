-- Folder owners: manage a Knowledge Base folder and everything under it.
CREATE TABLE "knowledge_folder_owners" (
    "id" TEXT NOT NULL,
    "folderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_folder_owners_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "knowledge_folder_owners_folderId_userId_key"
  ON "knowledge_folder_owners"("folderId", "userId");

CREATE INDEX "knowledge_folder_owners_userId_idx"
  ON "knowledge_folder_owners"("userId");

ALTER TABLE "knowledge_folder_owners"
  ADD CONSTRAINT "knowledge_folder_owners_folderId_fkey"
  FOREIGN KEY ("folderId") REFERENCES "knowledge_folders"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: folder creator becomes the first owner.
INSERT INTO "knowledge_folder_owners" ("id", "folderId", "userId", "createdAt")
SELECT
  'kfo_' || md5(f."id" || ':' || f."createdById"),
  f."id",
  f."createdById",
  CURRENT_TIMESTAMP
FROM "knowledge_folders" f
WHERE NOT EXISTS (
  SELECT 1
  FROM "knowledge_folder_owners" o
  WHERE o."folderId" = f."id" AND o."userId" = f."createdById"
);
