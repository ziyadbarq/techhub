import Link from "next/link";

import { ChevronRight, FileText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { RequestSearchInput } from "@/app/(dashboard)/workflows/requests/request-search-input";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { listSubmittableForms } from "@/interface-adapters/queries/workflow-requests.query";
import { requirePermission } from "@/lib/permissions/server";

export const dynamic = "force-dynamic";

export default async function WorkflowFormsPage(props: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT);

  const params = await props.searchParams;
  const q = (params.q ?? "").trim().slice(0, 200);

  const forms = await listSubmittableForms(q);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Browse Forms</h1>
          <p className="text-base text-muted-foreground max-w-2xl">
            Pick a request type to fill it out and send it for approval.
          </p>
        </header>
        <form role="search" method="GET" className="w-full sm:w-80">
          <RequestSearchInput
            defaultValue={q}
            placeholder="Search forms by name or description…"
            ariaLabel="Search forms"
            className="border-input bg-background placeholder:text-muted-foreground h-9 w-full rounded-md border px-3 text-sm"
          />
        </form>
      </div>

      {forms.length === 0 ? (
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">
            {q
              ? `No forms match "${q}".`
              : "No published forms are available yet. An administrator can publish an active form from Workflow Admin to make it available here."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {forms.map((f) => (
            <Link
              key={f.id}
              href={`/workflows/requests/new/${f.id}`}
              className="group bg-card hover:bg-muted/40 flex h-full flex-col rounded-xl border p-5 shadow-sm transition-colors"
            >
              <div className="flex items-start gap-3">
                <div className="bg-muted grid h-10 w-10 shrink-0 place-items-center rounded-lg">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold">{f.name}</h2>
                  {f.description ? (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {f.description}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between pt-5">
                {f.publishedVersionId ? (
                  <Badge variant="success">Published</Badge>
                ) : (
                  <Badge variant="outline">Draft only</Badge>
                )}
                <span className="flex items-center gap-1 text-sm font-medium">
                  Start
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
