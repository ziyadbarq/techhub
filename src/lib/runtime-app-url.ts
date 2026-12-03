/**
 * Resolve the public origin at runtime, even when the image was built for a
 * different environment.
 */
export function getRuntimeAppUrl(): string {
  const value: string | undefined = Reflect.get(
    process.env,
    "NEXT_PUBLIC_APP_URL",
  );
  if (!value) {
    throw new Error("NEXT_PUBLIC_APP_URL is required for notification links");
  }

  let url: URL;
  try {
    url = new URL(value.replace(/\/+$/, ""));
  } catch {
    throw new Error("NEXT_PUBLIC_APP_URL must be a valid HTTP(S) origin");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("NEXT_PUBLIC_APP_URL must be a valid HTTP(S) origin");
  }

  return url.origin;
}
