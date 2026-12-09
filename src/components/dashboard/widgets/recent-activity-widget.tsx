"use client";

/**
 * Recent activity: what the person did lately, as short sentences, with
 * repeats folded into one line so the card stays short.
 */

import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Activity,
  ChevronDown,
  CircleDot,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistance } from "date-fns";
import { Button } from "@/components/ui/button";
import { useDateFormat } from "@/contexts/user-preferences-context";
import { cn } from "@/lib/utils";
import { getMyRecentActivityAction } from "@/interface-adapters/controllers/my-dashboard.controller";

import {
  groupActivities,
  type ActivityGroup,
  type ActivityKind,
} from "./recent-activity";

/** Lines shown before "Show more". */
const SHOWN = 5;

const VISUAL: Record<ActivityKind, { icon: typeof Plus; color: string }> = {
  create: {
    icon: Plus,
    color:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200",
  },
  edit: {
    icon: Pencil,
    color: "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-200",
  },
  delete: {
    icon: Trash2,
    color: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200",
  },
  other: { icon: CircleDot, color: "bg-muted text-muted-foreground" },
};

function ago(iso: string): string {
  return formatDistance(new Date(iso), new Date(), { addSuffix: true });
}

export function RecentActivityWidget() {
  const { formatDateTimeWithTz } = useDateFormat();
  const [groups, setGroups] = useState<ActivityGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    async function fetchActivities() {
      try {
        setLoading(true);
        const result = await getMyRecentActivityAction();
        if (result.success) {
          setGroups(groupActivities(result.data));
        } else {
          toast.error(result.error);
        }
      } catch {
        toast.error("Failed to load recent activity");
      } finally {
        setLoading(false);
      }
    }

    fetchActivities();
  }, []);

  const visible = showAll ? groups : groups.slice(0, SHOWN);
  const hidden = groups.length - visible.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" />
          Recent activity
        </CardTitle>
        <CardDescription>What you did lately in TechHub</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: SHOWN }, (_, i) => (
              <div key={i} className="bg-muted h-9 animate-pulse rounded" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="text-muted-foreground flex h-32 items-center justify-center text-sm">
            Nothing yet
          </div>
        ) : (
          <>
            <ul className="divide-y">
              {visible.map((group) => {
                const visual = VISUAL[group.kind];
                const Icon = visual.icon;
                const spread =
                  group.count > 1 &&
                  ago(group.latestAt) !== ago(group.earliestAt);
                return (
                  <li
                    key={group.id}
                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                        visual.color,
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <p className="min-w-0 flex-1 truncate text-sm">
                      {group.text}
                    </p>
                    <time
                      dateTime={group.latestAt}
                      title={
                        spread
                          ? `From ${ago(group.earliestAt)} to ${ago(group.latestAt)}`
                          : formatDateTimeWithTz(group.latestAt)
                      }
                      className="text-muted-foreground shrink-0 text-xs"
                    >
                      {ago(group.latestAt)}
                    </time>
                  </li>
                );
              })}
            </ul>
            {groups.length > SHOWN ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground mt-3 w-full"
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? "Show less" : `Show ${hidden} more`}
                <ChevronDown
                  className={cn(
                    "ml-1 h-3.5 w-3.5 transition-transform",
                    showAll && "rotate-180",
                  )}
                />
              </Button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
