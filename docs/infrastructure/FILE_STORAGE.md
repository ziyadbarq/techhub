# File Storage

Every file TechHub keeps goes to the **private GCS bucket** in deployed environments (`GCS_BUCKET_NAME`; private files also need `GCS_ATTACHMENTS_PREFIX`). A pod's disk is not storage: it is lost on restart, not shared between pods, and Next.js does not serve files added to `public/` after the build.

| Files                             | Where (deployed)                                                              | Served by                                                                                   | Code                                              |
| --------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Asset and record attachments      | bucket                                                                        | `/api/attachments/[id]`                                                                     | `attachment.controller.ts`, `IFileStorageService` |
| Request attachments (FILE fields) | bucket (private)                                                              | `/api/workflow/attachments/[id]`                                                            | `src/lib/workflows/attachments/server.ts`         |
| Knowledge Base PDFs               | bucket (private)                                                              | `/api/knowledge-base/[id]/file` (in-page viewer only)                                       | `src/lib/knowledge-base/pdf-storage.ts`           |
| Profile photos                    | bucket, `avatars/<userId>/<size>.webp`                                        | `/api/avatars/[userId]/[version]/[size].webp` (signed-in users)                             | `image-optimization.service.ts`                   |
| Database backups                  | bucket (uploaded after `pg_dump` and verification; the local copy is removed) | `/api/backups/[id]/download`; restore fetches a temporary copy before touching the database | `database-backup.service.ts`                      |

- The service account needs read, write and delete on the bucket (e.g. `roles/storage.objectAdmin` on that bucket).
- Without a bucket (a developer machine on `next dev`), files go to local folders: `public/uploads` for attachments and photos, `.knowledge-base-dev/` and `.workflow-uploads-dev/` for private files, `local/backups` for backups. Private files fail closed outside `next dev`.
- Records created before a file moved to the bucket keep working: backups and photos stored on disk are still read from disk.
- `data/exports` (the data-export queue job) has no download page and is not used by the UI.

## Health checks

`/api/health` is liveness only. `/api/health?mode=ready` checks the database,
Redis, required environment settings, migrations and configured storage;
it returns 200 when ready and 503 otherwise. `/api/system-health` includes
storage diagnostics for authenticated callers, while anonymous callers receive
only the overall status. The maintenance health job also checks storage.

When GCS is configured, the check writes a small unique object under
`GCS_ATTACHMENTS_PREFIX/.health-check/`, reads it back and deletes it. A
missing prefix, permission failure, content mismatch, timeout or failed delete
makes storage unhealthy. The service account needs object create, read and
delete permissions. Results, including failures, are cached for 60 seconds
per process and concurrent checks share one operation; detection and recovery
can therefore take up to 60 seconds. Each GCS request has a 3-second timeout
and retries are disabled; the overall probe returns failure after 12 seconds.
Cleanup is attempted even after failures, including when a timed-out operation
later completes. A process crash or an ambiguous provider timeout can leave an
object behind: inspect logged health-check object keys and configure an
appropriate bucket lifecycle policy for the health-check prefix.

If `GCS_BUCKET_NAME` is absent, health reports local storage as healthy without
testing a bucket. This does not imply private files work in production: their
storage fails closed without GCS outside development.
