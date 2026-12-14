import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function RequestLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-8 w-80" />
          <Skeleton className="h-3.5 w-56" />
        </div>
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card className="p-5">
            <Skeleton className="h-3.5 w-24" />
            <div className="mt-3 space-y-2">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton
                  key={i}
                  className={i === 3 ? "h-3.5 w-3/5" : "h-3.5 w-full"}
                />
              ))}
            </div>
          </Card>
          <Card className="p-5">
            <Skeleton className="h-3.5 w-32" />
            <ul className="mt-4 space-y-3">
              {Array.from({ length: 5 }, (_, i) => (
                <li key={i} className="flex items-start gap-3">
                  <Skeleton className="h-7 w-7 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-[70%]" />
                    <Skeleton className="h-3 w-2/5" />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <Skeleton className="h-3.5 w-24" />
            <div className="mt-3 space-y-2">
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="h-10 w-full rounded-md" />
            </div>
          </Card>
          <Card className="p-5">
            <Skeleton className="h-3.5 w-20" />
            <div className="mt-3 space-y-2">
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton
                  key={i}
                  className={i === 2 ? "h-3.5 w-3/5" : "h-3.5 w-full"}
                />
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
