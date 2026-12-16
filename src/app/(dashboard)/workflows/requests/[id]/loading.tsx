import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function RequestLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Back button */}
      <Skeleton className="h-8 w-24 rounded-md" />

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </header>

      {/* Main two-column layout matching page.tsx */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
        {/* Main column */}
        <div className="min-w-0 space-y-6">
          {/* Details card */}
          <Card className="p-6">
            <Skeleton className="h-6 w-20" />
            <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-4 w-40" />
                </div>
              ))}
              <div className="space-y-2 sm:col-span-2">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            </div>
          </Card>

          {/* Progress card */}
          <Card className="p-6">
            <div className="flex items-baseline justify-between gap-4">
              <div className="flex items-baseline gap-3">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="mt-5 space-y-4">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="flex items-start gap-3">
                  <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5 pt-0.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Comments card */}
          <Card className="p-6">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="mt-4 h-20 w-full rounded-md" />
          </Card>
        </div>

        {/* Side panel */}
        <aside className="mt-6 flex flex-col gap-4 lg:mt-0">
          {/* Manage card */}
          <div className="border-border bg-card rounded-lg border p-4 shadow-sm">
            <Skeleton className="mb-3 h-4 w-16" />
            <div className="space-y-2">
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
          </div>

          {/* Requested by card */}
          <div className="border-border bg-card rounded-lg border p-4">
            <Skeleton className="h-3 w-20" />
            <div className="mt-2 flex items-center gap-3">
              <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
            </div>
            <div className="border-border mt-3 border-t pt-3">
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
