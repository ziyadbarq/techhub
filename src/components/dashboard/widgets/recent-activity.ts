/**
 * Turns audit-log rows ("knowledge:folder:create" on "knowledge_folder")
 * into short sentences ("Created a knowledge folder"), and folds runs of
 * the same action into one line ("Created 10 knowledge folders"), so the
 * dashboard's activity card stays short.
 */

export interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
}

export type ActivityKind = "create" | "edit" | "delete" | "other";

export interface ActivityGroup {
  id: string;
  /** "Created 10 knowledge folders". */
  text: string;
  count: number;
  kind: ActivityKind;
  /** The latest entry's time (ISO). */
  latestAt: string;
  /** The earliest entry's time (ISO), for a run of several. */
  earliestAt: string;
}

/** Verb (the action's last part) → past tense, and its icon kind. */
const VERBS: Record<string, { past: string; kind: ActivityKind }> = {
  create: { past: "Created", kind: "create" },
  add: { past: "Added", kind: "create" },
  import: { past: "Imported", kind: "create" },
  update: { past: "Edited", kind: "edit" },
  edit: { past: "Edited", kind: "edit" },
  move: { past: "Moved", kind: "edit" },
  rename: { past: "Renamed", kind: "edit" },
  publish: { past: "Published", kind: "create" },
  unpublish: { past: "Unpublished", kind: "edit" },
  archive: { past: "Archived", kind: "delete" },
  restore: { past: "Restored", kind: "create" },
  delete: { past: "Deleted", kind: "delete" },
  remove: { past: "Removed", kind: "delete" },
  void: { past: "Voided", kind: "delete" },
  assign: { past: "Assigned", kind: "edit" },
  unassign: { past: "Unassigned", kind: "edit" },
  revoke: { past: "Removed", kind: "delete" },
  "assign-permissions": { past: "Changed permissions on", kind: "edit" },
  approve: { past: "Approved", kind: "create" },
  reject: { past: "Rejected", kind: "delete" },
  enabled: { past: "Turned on", kind: "edit" },
  disabled: { past: "Turned off", kind: "edit" },
};

/** Actions that are a whole sentence on their own. */
const WHOLE: Record<string, string> = {
  "user:login": "Signed in",
  "user:logout": "Signed out",
};

/** Item types whose plain name differs from their key. */
const NOUNS: Record<string, string> = {
  "user-role": "role",
  user_role: "role",
  knowledge_article: "knowledge article",
  knowledge_folder: "knowledge folder",
};

function nounOf(entityType: string): string {
  const key = entityType.trim();
  const mapped = NOUNS[key] ?? NOUNS[key.toLowerCase()];
  if (mapped) return mapped;
  return (
    key
      // "AssetModel" → "Asset Model"
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[._:-]+/g, " ")
      .trim()
      .toLowerCase() || "item"
  );
}

function plural(noun: string): string {
  const words = noun.split(" ");
  const last = words.pop()!;
  const many = /[^aeiou]y$/.test(last)
    ? `${last.slice(0, -1)}ies`
    : /(s|x|z|ch|sh)$/.test(last)
      ? `${last}es`
      : `${last}s`;
  return [...words, many].join(" ");
}

function article(noun: string): string {
  return /^[aeiou]/.test(noun) ? "an" : "a";
}

function verbOf(action: string): string {
  const parts = action.split(":");
  return (parts[parts.length - 1] ?? "").trim().toLowerCase();
}

/** One entry, or a run of `count` alike, as a sentence. */
export function describeActivity(
  entry: Pick<ActivityEntry, "action" | "entityType">,
  count = 1,
): { text: string; kind: ActivityKind } {
  const whole = WHOLE[entry.action.toLowerCase()];
  if (whole) {
    return {
      text: count > 1 ? `${whole} ${count} times` : whole,
      kind: "other",
    };
  }
  const raw = verbOf(entry.action);
  const blocked = raw.endsWith("_blocked");
  const verb = VERBS[blocked ? raw.replace(/_blocked$/, "") : raw];
  const noun = nounOf(entry.entityType);
  const object =
    count > 1 ? `${count} ${plural(noun)}` : `${article(noun)} ${noun}`;
  if (blocked) {
    return {
      text:
        count > 1
          ? `Was stopped ${count} times from changing ${plural(noun)}`
          : `Was stopped from changing ${article(noun)} ${noun}`,
      kind: "other",
    };
  }
  if (!verb) return { text: `Changed ${object}`, kind: "edit" };
  return { text: `${verb.past} ${object}`, kind: verb.kind };
}

/** Newest first; a run of the same action on the same kind of item is one line. */
export function groupActivities(
  entries: readonly ActivityEntry[],
): ActivityGroup[] {
  const sorted = [...entries].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  const runs: ActivityEntry[][] = [];
  for (const entry of sorted) {
    const run = runs[runs.length - 1];
    const head = run?.[0];
    if (
      head &&
      head.action === entry.action &&
      head.entityType === entry.entityType
    ) {
      run.push(entry);
    } else {
      runs.push([entry]);
    }
  }
  return runs.map((run) => {
    const { text, kind } = describeActivity(run[0], run.length);
    return {
      id: run[0].id,
      text,
      count: run.length,
      kind,
      latestAt: run[0].createdAt,
      earliestAt: run[run.length - 1].createdAt,
    };
  });
}
