"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatDate } from "@/lib/utils/date-format";
import {
  ArrowLeft,
  BookOpen,
  ShieldCheck,
  LockKeyhole,
  History,
  Edit3,
  AlertCircle,
  Send,
  Archive,
  ExternalLink,
  Clock3,
  RotateCcw,
  ListTree,
  Tags,
} from "lucide-react";
import { usePermissions } from "@/hooks/use-permissions";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { parseBlocks } from "@/lib/knowledge-base/schema";
import { parseProperties } from "@/lib/knowledge-base/markdown";
import { KnowledgeBlocksView, outlineOf } from "./KnowledgeBlocksView";
import { Anchor, InlineText } from "./inline-text";
import { ProtectedPdfViewer } from "./ProtectedPdfViewer";
import {
  AgreementReportPanel,
  PolicyAgreementCard,
} from "./KnowledgeAgreement";

type RevisionInfo = { version: number; createdAt: string; editedById: string };
type KnowledgeDocument = {
  id: string;
  title: string;
  summary: string | null;
  classification: string;
  sourceType: string;
  blocks: unknown;
  fileName: string | null;
  fileSize: number | null;
  version: number;
  latestVersion: number;
  publishedVersion: number | null;
  updatedAt: string;
  requiresAcknowledgement: boolean;
  acknowledgedAt: string | null;
  previousAgreedVersion: number | null;
  canViewAgreements: boolean;
  canEdit: boolean;
  revisions: RevisionInfo[];
};

export function KnowledgeReader({
  articleId,
  draft,
  historicalVersion,
}: {
  articleId: string;
  draft: boolean;
  historicalVersion?: number;
}) {
  const { hasPermission } = usePermissions();
  const mayPublish = hasPermission(PERMISSIONS.KNOWLEDGE_BASE_PUBLISH);
  const mayArchive = hasPermission(PERMISSIONS.KNOWLEDGE_BASE_ARCHIVE);
  const mayEdit = hasPermission(PERMISSIONS.KNOWLEDGE_BASE_UPDATE);
  const [document, setDocument] = useState<KnowledgeDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const suffix = historicalVersion
        ? "?version=" + historicalVersion
        : draft
          ? "?draft=1"
          : "";
      const response = await fetch(
        `/api/knowledge-base/${encodeURIComponent(articleId)}${suffix}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Unable to open this document.");
      }
      setDocument(await response.json());
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to open the document.",
      );
    } finally {
      setLoading(false);
    }
  }, [articleId, draft, historicalVersion]);
  useEffect(() => {
    void reload();
  }, [reload]);

  // "On this page" follows the reader: the heading at the top of the view,
  // or near the end of the page (where headings can't reach the top) the
  // last one in view. A heading picked from the list is shown right away.
  const [currentHeading, setCurrentHeading] = useState<string | null>(null);
  const pickedAt = useRef(0);
  useEffect(() => {
    if (!document) return;
    const headings = Array.from(
      window.document.querySelectorAll<HTMLElement>("article [id^='kb-']"),
    );
    if (headings.length === 0) return;
    const onScroll = () => {
      if (Date.now() - pickedAt.current < 800) return;
      const atEnd =
        window.innerHeight + window.scrollY >=
        window.document.documentElement.scrollHeight - 4;
      const line = atEnd ? window.innerHeight * 0.6 : 120;
      let current: string | null = headings[0].id;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= line) current = heading.id;
        else break;
      }
      setCurrentHeading(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [document]);

  async function action(name: "publish" | "archive") {
    if (!document || busy) return;
    if (
      name === "archive" &&
      !window.confirm(
        "Archive this article? Its published version will no longer be available.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/knowledge-base/" + encodeURIComponent(articleId),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: name,
            expectedVersion: document.latestVersion,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to update publication status.");
      setSuccess(
        name === "publish"
          ? "The latest revision is now published."
          : "This article was archived.",
      );
      if (name === "publish") await reload();
      else window.location.assign("/knowledge-base");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to update article.",
      );
    } finally {
      setBusy(false);
    }
  }

  /** Records the reader's agreement; resolves false when it was not saved. */
  async function acknowledge(): Promise<boolean> {
    if (!document || busy) return false;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/knowledge-base/" + encodeURIComponent(articleId) + "/acknowledge",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agree: true }),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Unable to record your agreement.");
      setDocument((previous) =>
        previous
          ? { ...previous, acknowledgedAt: data.acknowledgedAt }
          : previous,
      );
      setSuccess("Thank you. Your agreement to this policy has been recorded.");
      return true;
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to record your agreement.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <div aria-busy="true" className="mx-auto max-w-6xl space-y-5">
        <div className="bg-muted h-10 w-64 animate-pulse rounded-xl" />
        <div className="bg-muted h-96 animate-pulse rounded-3xl" />
      </div>
    );
  if (!document)
    return (
      <div
        role="alert"
        className="mx-auto max-w-2xl rounded-2xl border p-9 text-center"
      >
        <AlertCircle className="mx-auto h-8 w-8 text-amber-500" />
        <p className="mt-4 font-semibold">{error || "Article unavailable"}</p>
        <Link
          href="/knowledge-base"
          className="mt-4 inline-block text-sm underline"
        >
          Back to library
        </Link>
      </div>
    );

  const blocks =
    document.sourceType === "EDITOR" ? parseBlocks(document.blocks) : [];
  const isPending = document.publishedVersion !== document.latestVersion;
  // Shown beside the article: its outline and its properties (front matter).
  const outline = outlineOf(blocks);
  const properties = blocks
    .filter((b) => b.type === "properties")
    .flatMap((b) => parseProperties(b.text));
  const revisionQuery = historicalVersion
    ? "?version=" + historicalVersion
    : draft
      ? "?draft=1"
      : "";

  const showPendingLink =
    !draft &&
    !historicalVersion &&
    document.canEdit &&
    !!document.publishedVersion &&
    isPending;
  const showPublishedLink =
    (!!draft || !!historicalVersion) && !!document.publishedVersion;
  const showEdit = mayEdit && document.canEdit;
  const showPublish =
    mayPublish &&
    document.canEdit &&
    !historicalVersion &&
    (draft || !document.publishedVersion);
  const showArchive = mayArchive && document.canEdit;
  const hasActions =
    showPendingLink ||
    showPublishedLink ||
    showEdit ||
    showPublish ||
    showArchive;
  // A policy this reader is asked to agree to (the published version).
  const agreementHere =
    document.requiresAcknowledgement &&
    document.publishedVersion === document.version &&
    !draft &&
    !historicalVersion;
  const actionButtons = (
    <>
      {!draft &&
        !historicalVersion &&
        document.canEdit &&
        document.publishedVersion &&
        isPending && (
          <Link
            href={`/knowledge-base/${articleId}?draft=1`}
            className="hover:bg-muted rounded-xl border px-3 py-2 text-xs font-semibold"
          >
            View pending draft
          </Link>
        )}
      {(draft || historicalVersion) && document.publishedVersion && (
        <Link
          href={"/knowledge-base/" + articleId}
          className="hover:bg-muted rounded-xl border px-3 py-2 text-xs font-semibold"
        >
          Published version
        </Link>
      )}
      {mayEdit && document.canEdit && (
        <Link
          href={`/knowledge-base/${articleId}/edit`}
          className="hover:bg-muted inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold"
        >
          <Edit3 className="h-4 w-4" /> Edit
        </Link>
      )}
      {mayPublish &&
        document.canEdit &&
        !historicalVersion &&
        (draft || !document.publishedVersion) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void action("publish");
            }}
            className="bg-barq-yellow text-barq-black inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Publish v{document.latestVersion}
          </button>
        )}
      {mayArchive && document.canEdit && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void action("archive");
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-red-300/30 px-4 py-2 text-sm font-semibold text-red-600 disabled:opacity-50 dark:text-red-300"
        >
          <Archive className="h-4 w-4" /> Archive
        </button>
      )}
    </>
  );

  return (
    <div className="w-full space-y-7 pb-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/knowledge-base"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-sm font-medium"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Knowledge Base
        </Link>
        {/* Wide screens: these sit in the side panel, always in view. */}
        <div className="flex flex-wrap gap-2 lg:hidden">{actionButtons}</div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
        >
          {success}
        </p>
      )}

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <article className="bg-card min-w-0 overflow-hidden rounded-xl border shadow-sm">
          <div className="bg-muted/30 border-b px-7 py-8 sm:px-11 sm:py-10">
            <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs font-semibold tracking-[.14em] uppercase">
              <span className="inline-flex items-center gap-1.5">
                {document.classification === "RESTRICTED" ? (
                  <LockKeyhole className="h-3.5 w-3.5" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                {document.classification}
              </span>
              <span className="opacity-50">/</span>
              <span>Version {document.version}</span>
            </div>
            <h1 className="mt-5 text-3xl leading-tight font-semibold tracking-[-.035em] break-words sm:text-4xl">
              {document.title}
            </h1>
            {document.summary && (
              <p className="text-muted-foreground mt-5 max-w-2xl text-sm leading-7 sm:text-base">
                {document.summary}
              </p>
            )}
            <div className="border-border text-muted-foreground mt-8 flex flex-wrap gap-4 border-t pt-5 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="h-4 w-4" /> Updated{" "}
                {formatDate(document.updatedAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                {historicalVersion
                  ? "Historical revision"
                  : draft || !document.publishedVersion
                    ? "Working revision"
                    : "Published knowledge"}
              </span>
            </div>
          </div>
          <div className="px-7 py-9 sm:px-11 sm:py-12">
            {document.sourceType === "PDF" ? (
              <div className="space-y-4">
                <ProtectedPdfViewer
                  src={`/api/knowledge-base/${articleId}/file${revisionQuery}`}
                />
              </div>
            ) : (
              <KnowledgeBlocksView blocks={blocks} />
            )}
          </div>

          {document.requiresAcknowledgement &&
            document.publishedVersion === document.version &&
            !draft &&
            !historicalVersion && (
              <div id="kb-agreement" className="scroll-mt-24">
                <PolicyAgreementCard
                  version={document.version}
                  agreedAt={document.acknowledgedAt}
                  previousAgreedVersion={document.previousAgreedVersion}
                  busy={busy}
                  onAgree={acknowledge}
                />
              </div>
            )}
        </article>

        {/* Stays in view while reading */}
        {/* The actions card comes first and stays in view; the outline,
            properties and details under it scroll on their own when taller
            than the screen. */}
        <aside className="flex flex-col gap-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
          {hasActions || agreementHere ? (
            <div className="bg-card hidden shrink-0 rounded-xl border p-5 shadow-sm lg:block">
              <p className="text-muted-foreground text-xs">
                Version {document.version} ·{" "}
                {historicalVersion
                  ? "historical revision"
                  : draft || !document.publishedVersion
                    ? "working revision"
                    : "published"}
              </p>
              {hasActions ? (
                <div className="mt-3 flex flex-wrap gap-2">{actionButtons}</div>
              ) : null}
              {agreementHere ? (
                document.acknowledgedAt ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-4 w-4" /> You agreed to this
                    version · {formatDate(document.acknowledgedAt)}
                  </p>
                ) : (
                  <a
                    href="#kb-agreement"
                    className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:bg-amber-400/10 dark:text-amber-200"
                  >
                    Your agreement is needed
                    <span aria-hidden>↓</span>
                  </a>
                )
              ) : null}
            </div>
          ) : null}
          <div className="min-h-0 space-y-5 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            {outline.length > 1 ? (
              <nav
                aria-label="On this page"
                className="bg-card rounded-xl border p-5 shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <ListTree className="text-muted-foreground h-4 w-4" />
                  <h2 className="text-sm font-semibold">On this page</h2>
                </div>
                <ol className="mt-3 space-y-0.5 text-sm">
                  {outline.map((entry) => (
                    <li key={entry.id}>
                      <a
                        href={`#${entry.id}`}
                        title={entry.text}
                        onClick={() => {
                          pickedAt.current = Date.now();
                          setCurrentHeading(entry.id);
                        }}
                        aria-current={
                          currentHeading === entry.id ? "location" : undefined
                        }
                        className={
                          "hover:text-foreground hover:bg-muted block truncate rounded-md border-l-2 px-2 py-1 transition-colors " +
                          (currentHeading === entry.id
                            ? "border-barq-yellow text-foreground bg-muted/60 font-medium "
                            : "text-muted-foreground border-transparent ") +
                          (entry.level === 2
                            ? "pl-5 text-[13px]"
                            : entry.level === 3
                              ? "pl-8 text-[12.5px]"
                              : "")
                        }
                      >
                        {entry.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            {properties.length > 0 ? (
              <div className="bg-card rounded-xl border p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Tags className="text-muted-foreground h-4 w-4" />
                  <h2 className="text-sm font-semibold">Properties</h2>
                </div>
                <dl className="mt-3 space-y-2.5 text-sm">
                  {properties.map((property, i) => (
                    <div key={`${property.key}-${i}`} className="min-w-0">
                      <dt className="text-muted-foreground text-xs">
                        {humanizeKey(property.key)}
                      </dt>
                      <dd className="mt-0.5 font-medium break-words">
                        <PropertyValue value={property.value} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            <div className="bg-card rounded-xl border p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <BookOpen className="text-muted-foreground h-5 w-5" />
                <h2 className="font-semibold">Document details</h2>
              </div>
              <dl className="mt-5 space-y-4 text-sm">
                <div>
                  <dt className="text-muted-foreground text-xs">Format</dt>
                  <dd className="mt-1 font-medium">
                    {document.sourceType === "PDF"
                      ? "View-only PDF"
                      : "Knowledge article"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Classification
                  </dt>
                  <dd className="mt-1 font-medium">
                    {document.classification}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Published revision
                  </dt>
                  <dd className="mt-1 font-medium">
                    {document.publishedVersion
                      ? "v" + document.publishedVersion
                      : "Not published"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Employee agreement
                  </dt>
                  <dd className="mt-1 font-medium">
                    {document.requiresAcknowledgement
                      ? "Required"
                      : "Not required"}
                  </dd>
                </div>
              </dl>
            </div>
            {document.canViewAgreements &&
              document.requiresAcknowledgement &&
              document.publishedVersion === document.version &&
              !draft &&
              !historicalVersion && (
                <AgreementReportPanel
                  articleId={articleId}
                  version={document.version}
                />
              )}
            {document.revisions.length > 0 && (
              <div className="bg-card rounded-xl border p-6 shadow-sm">
                <div className="flex items-center gap-2">
                  <History className="text-muted-foreground h-5 w-5" />
                  <h2 className="font-semibold">Revision history</h2>
                </div>
                <ol className="mt-5 space-y-4">
                  {document.revisions.map((revision) => (
                    <li
                      key={revision.version}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <Link
                        href={`/knowledge-base/${articleId}?version=${revision.version}`}
                        className="font-medium hover:underline"
                      >
                        Version {revision.version}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(revision.createdAt)}
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="text-muted-foreground mt-4 text-xs">
                  Revision snapshots are retained for auditability.
                </p>
              </div>
            )}
            <Link
              href="/knowledge-base"
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium"
            >
              <RotateCcw className="h-4 w-4" /> Browse library{" "}
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** "publishedAt" → "Published at", "doc_url" → "Doc url". */
function humanizeKey(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

/** A property's value: links open, dates read as dates. */
function PropertyValue({ value }: { value: string }) {
  if (/^https?:\/\/\S+$/.test(value)) {
    return <Anchor href={value}>{value.replace(/^https?:\/\//, "")}</Anchor>;
  }
  if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(value)) {
    return <>{formatDate(value)}</>;
  }
  return <InlineText text={value} />;
}
