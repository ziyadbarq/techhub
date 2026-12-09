"use client";

import {
  Briefcase,
  Building2,
  Check,
  Copy,
  ExternalLink,
  LoaderCircle,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface UserCardData {
  name: string;
  email: string | null;
  title: string | null;
  department: string | null;
  isActive: boolean;
  hasPerson: boolean;
  profileUrl: string | null;
}

export interface UserQuickRef {
  id?: string | null;
  personId?: string | null;
  name: string;
  delegatedFrom?: { id?: string | null; name: string } | null;
}

const cardCache = new Map<string, UserCardData>();
const inflightCache = new Map<string, Promise<UserCardData | null>>();

function cacheKeyOf(
  userId?: string | null,
  personId?: string | null,
): string | null {
  if (userId) return `user:${userId}`;
  if (personId) return `person:${personId}`;
  return null;
}

async function fetchUserCard(
  userId?: string | null,
  personId?: string | null,
): Promise<UserCardData | null> {
  const key = cacheKeyOf(userId, personId);
  if (!key) return null;
  const cached = cardCache.get(key);
  if (cached) return cached;
  const inflight = inflightCache.get(key);
  if (inflight) return inflight;

  const url = userId
    ? `/api/workflow/users/${encodeURIComponent(userId)}/card`
    : `/api/workflow/users/${encodeURIComponent(personId!)}/card?by=person`;

  const promise = fetch(url)
    .then((res) => (res.ok ? (res.json() as Promise<UserCardData>) : null))
    .then((data) => {
      if (data) cardCache.set(key, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightCache.delete(key);
    });

  inflightCache.set(key, promise);
  return promise;
}

function initialsOf(name: string): string {
  const parts = name.split(/[\s@.]+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/**
 * Clickable user name that opens a popover with email, job title, department,
 * and (for admins / user managers) a link to the person's full profile.
 *
 * When neither `userId` nor `personId` is provided (e.g. a role description
 * or legacy snapshot without an ID), renders plain non-interactive text.
 */
export function UserQuickCard({
  userId,
  personId,
  name,
  className,
  children,
  align = "start",
}: {
  userId?: string | null;
  personId?: string | null;
  name: string;
  className?: string;
  children?: ReactNode;
  align?: "start" | "center" | "end";
}) {
  const key = cacheKeyOf(userId, personId);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<UserCardData | null>(() =>
    key ? (cardCache.get(key) ?? null) : null,
  );
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!key) {
    return <span className={className}>{children ?? name}</span>;
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) return;
    const cached = key ? cardCache.get(key) : undefined;
    if (cached) {
      setData(cached);
      setFailed(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    void fetchUserCard(userId, personId).then((result) => {
      setLoading(false);
      if (result) {
        setData(result);
      } else {
        setFailed(true);
      }
    });
  }

  function copyEmail(email: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(email).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "inline cursor-pointer rounded-sm text-left underline decoration-current/40 decoration-dotted underline-offset-4 transition-colors hover:decoration-solid focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)] focus-visible:outline-none",
            className,
          )}
        >
          {children ?? name}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        onClick={(e) => e.stopPropagation()}
        className="z-[80] w-80 rounded-lg border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] p-4 shadow-lg"
      >
        {loading ? (
          <div className="flex items-center gap-2 py-3 text-sm text-[var(--color-stone)]">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            <span>Loading details…</span>
          </div>
        ) : failed || !data ? (
          <div className="space-y-1">
            <p className="text-body-sm-medium text-[var(--color-ink)]">
              {name}
            </p>
            <p className="text-caption text-[var(--color-stone)]">
              Unable to load user details.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-xs font-semibold text-[var(--color-canvas)]"
              >
                {initialsOf(data.name)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-body-sm-medium truncate text-[var(--color-ink)]">
                    {data.name}
                  </p>
                  {!data.isActive ? (
                    <span className="shrink-0 rounded-full bg-rose-100 px-1.5 py-px text-[10px] font-semibold text-rose-800 dark:bg-rose-400/15 dark:text-rose-200">
                      Inactive
                    </span>
                  ) : null}
                </div>
                {data.title ? (
                  <p className="text-caption truncate text-[var(--color-stone)]">
                    {data.title}
                  </p>
                ) : null}
              </div>
            </div>

            <dl className="space-y-2 border-t border-[var(--color-hairline-soft)] pt-3 text-xs">
              {data.email ? (
                <div className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--color-stone)]" />
                  <a
                    href={`mailto:${data.email}`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {data.email}
                  </a>
                  <button
                    type="button"
                    onClick={() => copyEmail(data.email!)}
                    title="Copy email"
                    className="shrink-0 rounded p-1 text-[var(--color-stone)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ) : null}

              {data.title ? (
                <div className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Briefcase className="h-3.5 w-3.5 shrink-0 text-[var(--color-stone)]" />
                  <span className="min-w-0 truncate">{data.title}</span>
                </div>
              ) : null}

              {data.department ? (
                <div className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-stone)]" />
                  <span className="min-w-0 truncate">{data.department}</span>
                </div>
              ) : null}

              {!data.hasPerson ? (
                <p className="text-[11px] text-[var(--color-stone)]">
                  No directory profile linked to this account.
                </p>
              ) : null}
            </dl>

            {data.profileUrl ? (
              <div className="border-t border-[var(--color-hairline-soft)] pt-2.5">
                <Link
                  href={data.profileUrl}
                  className="text-caption-bold inline-flex items-center gap-1.5 text-[var(--color-brand-blue)] hover:underline"
                >
                  View full profile
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ) : null}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Renders a list of clickable users ("Ahmed, Sara, Ali and 2 others"),
 * where each visible user opens `<UserQuickCard>` and "N others" opens a
 * popover listing the remaining clickable users.
 */
export function UserQuickList({
  users,
  max = 3,
  itemClassName,
}: {
  users: readonly UserQuickRef[];
  max?: number;
  itemClassName?: string;
}) {
  const visible = users.slice(0, max);
  const rest = users.slice(max);

  return (
    <>
      {visible.map((user, index) => (
        <Fragment key={`${user.id ?? user.personId ?? user.name}-${index}`}>
          {index > 0 ? ", " : null}
          <UserQuickCard
            userId={user.id}
            personId={user.personId}
            name={user.name}
            className={itemClassName}
          />
          {user.delegatedFrom ? (
            <span className="font-normal text-[var(--color-stone)]">
              {" "}
              (delegated from{" "}
              <UserQuickCard
                userId={user.delegatedFrom.id}
                name={user.delegatedFrom.name}
                className="text-[var(--color-charcoal)]"
              />
              )
            </span>
          ) : null}
        </Fragment>
      ))}
      {rest.length > 0 ? (
        <>
          {" and "}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                className="inline cursor-pointer rounded-sm underline decoration-current/40 decoration-dotted underline-offset-4 hover:decoration-solid"
              >
                {rest.length} other{rest.length === 1 ? "" : "s"}
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              onClick={(e) => e.stopPropagation()}
              className="z-[75] w-64 rounded-lg border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] p-2 shadow-lg"
            >
              <ul className="space-y-1">
                {rest.map((user, index) => (
                  <li
                    key={`${user.id ?? user.personId ?? user.name}-${index}`}
                    className="rounded px-2 py-1 text-xs hover:bg-[var(--color-surface-soft)]"
                  >
                    <UserQuickCard
                      userId={user.id}
                      personId={user.personId}
                      name={user.name}
                      className="font-medium text-[var(--color-ink)]"
                    />
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        </>
      ) : null}
    </>
  );
}
