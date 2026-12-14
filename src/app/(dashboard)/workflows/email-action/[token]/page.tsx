import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { peekEmailActionToken } from "@/interface-adapters/queries/workflow-email-action.query";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { isFeatureEnabled } from "@/lib/features/server";

import { EmailActionConfirmClient } from "./email-action-confirm-client";

export const dynamic = "force-dynamic";

export default async function WorkflowEmailActionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const userId = await getCurrentUserId();
  if (!userId) {
    redirect(
      `/login?from=${encodeURIComponent(`/workflows/email-action/${token}`)}`,
    );
  }

  if (!(await isFeatureEnabled(FEATURE_FLAGS.WORKFLOW_ENGINE))) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Card className="space-y-4 p-5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Requests are switched off
          </h1>
          <p className="text-sm text-muted-foreground">
            The workflow engine is currently disabled. Contact an administrator
            to enable it.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const details = await peekEmailActionToken(token);

  if (!details) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Card className="space-y-4 p-5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Link not valid
          </h1>
          <p className="text-sm text-muted-foreground">
            This link isn&apos;t valid. Open your inbox in TechHub instead.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/workflows/inbox">Open inbox</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (details.userId !== userId) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Card className="space-y-4 p-5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            This link isn&apos;t for you
          </h1>
          <p className="text-sm text-muted-foreground">
            It was sent to someone else, so it can&apos;t be used from your
            account. If it&apos;s for you, sign in with the account it was sent
            to.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/workflows/inbox">Open inbox</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const requestHref = `/workflows/requests/${details.requestId}`;

  if (details.status !== "ACTIVE" || !details.stepActive) {
    const title =
      details.status === "CONSUMED" ? "Already done" : "Link no longer valid";
    const message =
      details.status === "CONSUMED"
        ? "This action was already recorded."
        : details.status === "EXPIRED"
          ? "This link has expired. Open the request in TechHub to act on it."
          : "This step isn't waiting for this action any more. Open the request in TechHub to see where it is.";

    return (
      <div className="mx-auto max-w-lg py-10">
        <Card className="space-y-4 p-5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <p className="text-sm text-muted-foreground">{message}</p>
          <dl className="border-border grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 border-t pt-4 text-sm">
            {details.referenceNumber ? (
              <>
                <dt className="text-muted-foreground">Reference</dt>
                <dd className="text-foreground font-medium">
                  {details.referenceNumber}
                </dd>
              </>
            ) : null}
            {details.formName ? (
              <>
                <dt className="text-muted-foreground">Request</dt>
                <dd className="text-foreground font-medium">
                  {details.formName}
                </dd>
              </>
            ) : null}
            {details.requesterName ? (
              <>
                <dt className="text-muted-foreground">Requested by</dt>
                <dd className="text-foreground font-medium">
                  {details.requesterName}
                </dd>
              </>
            ) : null}
          </dl>
          <div className="pt-2">
            <Button asChild variant="default" size="sm">
              <Link href={requestHref}>Open request in TechHub</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg py-10">
      <EmailActionConfirmClient token={token} details={details} />
    </div>
  );
}
