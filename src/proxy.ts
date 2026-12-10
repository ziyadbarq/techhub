import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isPublicRoute } from "@/config/protected-routes";
import { SESSION_COOKIE_NAMES } from "@/lib/auth/cookie-names";
import { withRequestContext, generateRequestId } from "@/lib/request-context";

/**
 * Global Authentication Proxy (Next.js 16 Proxy Convention)
 *
 * Purpose: First line of defense for route protection (Hybrid approach)
 * - Checks for Better Auth session cookie
 * - Redirects unauthenticated users to /login
 * - Works alongside component-level checks (requireAuth/getSession)
 * - Establishes request context for logging and tracing
 *
 * Defense in Depth Strategy:
 * 1. This proxy: Fast redirect at network boundary (prevents unauthorized page loads)
 * 2. Template check: Server-side requireAuth() in dashboard template
 * 3. Component checks: Page-level permission verification
 *
 * Request Context:
 * - Extracts/generates request ID from x-request-id header
 * - Creates AsyncLocalStorage context for entire request lifecycle
 * - Logger automatically includes context in all logs
 * - Enables request correlation and distributed tracing
 *
 * Note: Runs on Node.js runtime (Next.js 16 default)
 * - Uses lightweight cookie check for initial routing decisions
 * - Server components provide full session validation and authorization
 */

/**
 * Check if user has a Better Auth session cookie
 * (Lightweight check for proxy routing - full validation happens in server components)
 */
// Static assets in public/ and metadata files (not dynamic page routes like /users/a@barq.com)
const STATIC_FILE_PATH =
  /\.(?:png|jpe?g|gif|svg|webp|ico|avif|bmp|css|js|mjs|map|woff2?|ttf|eot|otf|txt|xml|json|webmanifest)$/i;

function hasSessionCookie(request: NextRequest): boolean {
  // Cookie name depends on the deployment scheme (see cookie-names.ts)
  return SESSION_COOKIE_NAMES.some(
    (name) => !!request.cookies.get(name)?.value,
  );
}

/**
 * Proxy function - runs on every request matching the config
 *
 * Wraps all requests in AsyncLocalStorage context for request tracking
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Extract or generate request ID
  const requestId = request.headers.get("x-request-id") || generateRequestId();
  const correlationId = request.headers.get("x-correlation-id") || requestId;

  // Execute request within context
  return withRequestContext(
    {
      requestId,
      correlationId,
      path: pathname,
      method: request.method,
      // userId will be added later via updateRequestContext() after session check
    },
    async () => {
      // API routes enforce their own auth (session, permission, or token secret).
      // A page-style login redirect would break token callers such as cron and events.
      // Static files (public/, e.g. /logos/*) must stay reachable without a session;
      // the image optimizer fetches them over HTTP without cookies.
      if (pathname.startsWith("/api/") || STATIC_FILE_PATH.test(pathname)) {
        return NextResponse.next();
      }

      // Redirect authenticated users from landing page to dashboard
      if (pathname === "/" && hasSessionCookie(request)) {
        return NextResponse.redirect(new URL("/dashboard", request.url));
      }

      // Redirect authenticated users from auth pages to dashboard.
      // `/setup` is handled by the server page itself so recovery remains reachable
      // even if a previous attempt left behind a stale/invalid session cookie.
      if (
        (pathname === "/login" || pathname === "/register") &&
        hasSessionCookie(request)
      ) {
        return NextResponse.redirect(new URL("/dashboard", request.url));
      }

      // Allow public routes to pass through
      if (isPublicRoute(pathname)) {
        return NextResponse.next();
      }

      // Check for session cookie (lightweight check)
      if (!hasSessionCookie(request)) {
        // User not authenticated - redirect to login with return URL
        const url = new URL("/login", request.url);
        url.searchParams.set("from", pathname);
        return NextResponse.redirect(url);
      }

      // User has session cookie - allow request to proceed
      // Note: Full session validation happens in server components (template.tsx)
      return NextResponse.next();
    },
  );
}

/**
 * Configure which routes the proxy runs on
 *
 * Matcher excludes:
 * - Static files (_next/static)
 * - Image optimization (_next/image)
 * - Favicon and other static assets
 */
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico (favicon file)
     * - public folder
     */
    "/((?!_next/static|_next/image|favicon.ico|public).*)",
  ],
};
