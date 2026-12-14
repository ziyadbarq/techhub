import { Skeleton } from "@/components/ui/skeleton";

/** A4-shaped placeholder; overrides the asset detail skeleton above it. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-[210mm] space-y-4">
      <div className="flex justify-between">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-9 w-44" />
      </div>
      <div className="aspect-[210/297] w-full space-y-6 bg-white p-[14mm] shadow">
        <div className="flex justify-between">
          <Skeleton className="h-8 w-24 bg-muted" />
          <Skeleton className="h-10 w-48 bg-muted" />
        </div>
        <Skeleton className="mx-auto h-5 w-40 bg-muted" />
        <Skeleton className="h-32 w-full bg-muted" />
        <Skeleton className="mx-auto h-5 w-32 bg-muted" />
        <Skeleton className="h-20 w-full bg-muted" />
        <Skeleton className="h-24 w-full bg-muted" />
      </div>
    </div>
  );
}
