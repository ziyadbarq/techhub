import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Old URL — keep bookmarks working. */
export default async function WorkflowEmailLogRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value) next.set(key, value);
  }
  const query = next.toString();
  redirect(`/workflows/admin/emails${query ? `?${query}` : ""}`);
}
