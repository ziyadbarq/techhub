/**
 * Welcome Banner Widget
 * Displays a personalized greeting with the user's name and time-based message
 */

"use client";

import { useCurrentPersonContext } from "@/contexts/current-person-context";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateFull } from "@/lib/utils/date-format";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getFormattedDate(): string {
  return formatDateFull(new Date());
}

export function WelcomeBannerWidget() {
  const { person, isLoading, hasLinkedPerson } = useCurrentPersonContext();

  if (isLoading) {
    return (
      <Card className="border-border border-l-brand-accent bg-card border-l-4 shadow-xs">
        <CardContent className="py-6">
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-48" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const displayName = hasLinkedPerson ? person?.firstName || "User" : "User";

  return (
    <Card className="border-border border-l-brand-accent bg-card border-l-4 shadow-xs">
      <CardContent className="py-6">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">
          {getGreeting()}, {displayName}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {getFormattedDate()}
        </p>
      </CardContent>
    </Card>
  );
}
