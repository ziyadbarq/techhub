# Knowledge Base — TechHub

## Scope

Knowledge Base is an internal, permission-controlled library for Barq policies, cybersecurity guidance, procedures, and reusable technical articles.

The first version supports:

- Two formats: **PDF upload** and **structured block editor** (plain text, headings, lists and quotes; no arbitrary HTML).
- Editor blocks: text, three heading levels, lists, quotes, **code** (with a language), **tables** (Markdown pipe tables), **dividers** and **properties**. Inline `code`, **bold**, _italic_ and links are drawn from the text; nothing is stored or rendered as HTML. Up to 5,000 blocks of up to 100,000 characters each (`src/lib/knowledge-base/schema.ts`).
- **Pasting Markdown** keeps its structure (`src/lib/knowledge-base/markdown.ts`): a `---` front matter's `title` and `description` fill an empty title and summary, its other keys become a properties block; a first `# Title` and a lead quote that repeat them are dropped; `##` / `###` / `####` become the three heading levels, and a bold line on its own (an FAQ question) the third; each code fence becomes one code block, each pipe table one table block, and a paragraph's lines one paragraph. Word or email text is still split line by line.
- **Pasting from a web page or Word** uses the formatted copy the browser puts on the clipboard (`src/lib/knowledge-base/html-import.ts`): headings keep their level and numbering, tables become table blocks (lines and list items inside a cell kept as lines), lists become list blocks, and bold, italic, code and http(s) links carry over as text. A "Table of Contents" and its in-page links, scripts, styles and images are dropped. The HTML is only read — parsed into an inert document — and never stored. It takes precedence over the plain text; Markdown source (which has no such structure in its formatted copy) is read as Markdown.
- The reader uses the full width, with a side panel that stays in view: **On this page** (the headings, the current one highlighted), **Properties** (links open, dates read as dates), document details and revisions.
- Folders organize documents; classification is INTERNAL or RESTRICTED. (The older `category` column still exists but isn't shown or asked for: new documents get `GENERAL`, edits keep the stored value.)
- The editor keeps its text tools, Templates, Preview, Save draft and Save & publish in a floating dock at the bottom of the screen.
- Folders nest at most three levels deep (top folder, subfolder, sub-subfolder). Creating or moving a folder past that is refused (`FOLDER_DEPTH_LIMIT`); the deepest level holds documents only.
- Draft revisions, controlled publication, and a published snapshot that remains unchanged while edits are in progress.
- Audit records for create, edit, publish and archive; revision metadata.
- Per-version policy agreement, when the author marks a policy as requiring it: the reader ticks "I have read and agree" and confirms; a newly published version asks again and tells the reader which version they last agreed to.
- Agreement report for document owners (Knowledge Base update or publish): agreed / pending people for the current published version, with CSV export. The audience is every user holding Knowledge Base view (plus restricted view for RESTRICTED documents) through an active, unexpired role, excluding inactive or excluded people.
- Catalog search across published article content and metadata. PDF search covers metadata, not embedded PDF text.
- Historical revision access for authorized editors/publishers.
- View-only PDF reader: pages are drawn on canvases in the page (pdf.js, no text layer), so nobody can select, copy, download or print the policy. There is no download endpoint.

## Paths

- `/knowledge-base` — catalog
- `/knowledge-base/new` — create a draft
- `/knowledge-base/[id]` — published document / authorized unpublished draft
- `/knowledge-base/[id]/edit` — editor
- `/api/knowledge-base` — catalog and article creation
- `/api/knowledge-base/upload` — private PDF upload or new PDF version
- `/api/knowledge-base/[id]` — read, edit, publish, archive
- `/api/knowledge-base/[id]/file` — PDF bytes for the in-page viewer only (requires the `x-knowledge-viewer: 1` header, so opening the URL directly is refused)
- `/api/knowledge-base/[id]/acknowledge` — agreement to the published version (body `{ "agree": true }` required)
- `/api/knowledge-base/[id]/agreements` — agreement report for owners (`?format=csv` to export)

## Feature Flag

`KNOWLEDGE_BASE` is **OFF by default**, category LAYER_3, depends on RBAC.
After migrations and Prisma Client generation, run the approved feature/permission seed and enable the flag in Admin → Feature Flags.

## Permissions

| Key                              | Meaning                                        |
| -------------------------------- | ---------------------------------------------- |
| `knowledge-base:view`            | Browse accessible published documents          |
| `knowledge-base:create`          | Create an editor article or PDF draft          |
| `knowledge-base:update`          | Edit a draft, replace a PDF, inspect revisions |
| `knowledge-base:publish`         | Publish an immutable revision                  |
| `knowledge-base:archive`         | Archive a document; no hard delete             |
| `knowledge-base:view:restricted` | See or create RESTRICTED documents             |

No non-admin role receives the new permissions automatically. Grant appropriate access through TechHub Roles; the system administrator receives all permissions from RBAC seeding.

## Security & deployment gates

1. Apply `20261110150000_add_knowledge_base` migration via GitLab/DevOps pipeline, after applying the earlier role migration.
2. Generate Prisma Client: `npm run db:generate`.
3. Run the approved RBAC + feature seed: `npm run db:seed`. Check existing custom role permissions remain intact.
4. Enable the feature for intended users after creating their access policy.
5. **PDF requires `GCS_BUCKET_NAME` and `GCS_ATTACHMENTS_PREFIX` with a private GCS bucket, uniform bucket-level access, and correct Workload Identity.** The upload fails closed when those settings are absent; it never stores KB policies in `public/uploads`. Exception for developer machines: under `next dev` without GCS, PDFs go to the git-ignored, never-served `.knowledge-base-dev/` folder in the project, so uploads work locally with no setup. Production builds never use it.
6. Before real employee policy uploads, arrange malware scanning, file retention/legal review, cloud access logging, and a cyber risk assessment. File signature validation is not antivirus scanning.
7. Run `npm run generate:routes`, `npm run validate`, then test Editor/PDF create and update, publication visibility, restricted authorization, anonymous rejections, stale-version conflicts, archive, and acknowledgement revocation for a new published version.

### Known limitations of v1

- PDF text indexing/OCR, Word documents, automatic review-and-approval workflow, targeted role-by-role document visibility, and an enterprise-wide (cross-document) agreement dashboard are **not implemented**. Per-document agreement reports are available.
- PDF protection deters copying; it can't prevent screenshots or a technically skilled reader extracting the file the browser received.
- Catalog API returns at most 250 recent records; add cursor pagination before large-scale rollout.
- Archived articles are hidden; recovery requires a managed administrative procedure.
- Publishing is permission-gated but has no second-person approval step yet.

## Data model

`KnowledgeArticle` is the working draft and publication pointer. `KnowledgeRevision` stores immutable content snapshots; `KnowledgeAcknowledgement` captures acceptance by user and published version. The PDF object is stored in private GCS; revision metadata references its opaque storage path.

No public/unverified URLs, HTML rendering, anonymous document access, or QR codes.
