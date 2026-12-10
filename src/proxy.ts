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
 * - Redirects unauthenticated users to /login (preserving path + query string)
 * - Works alongside server-side checks (requireAuth/getSession)
 * - Propagates x-request-id and x-correlation-id headers to downstream routes and responses
 *
 * Defense in Depth Strategy:
 * 1. This proxy: Fast redirect at network boundary (prevents unauthorized page loads)
 * 2. Template check: Server-side requireAuth() in dashboard template
 * 3. Component checks: Page-level permission verification
 *
 * Request Tracing:
 * - Extracts or generates x-request-id and x-correlation-id
 * - Forwards both headers to downstream Route Handlers and Server Components
 * - Echoes both headers on every response (pass-through and redirect)
 * - Note: AsyncLocalStorage does not cross the proxy boundary into downstream
 *   handlers; downstream code reads the forwarded headers when needed.
 *
 * Note: Runs on Node.js runtime (Next.js 16 default)
 * - Uses lightweight cookie presence check for initial routing decisions
 * - Never redirects authenticated-looking cookies away from /login, /register,
 *   or / here: a stale/expired cookie would otherwise cause a redirect loop
 *   with requireAuth(). Those pages validate the session before redirecting.
 */

// Public static assets (logos, avatars, icons, fonts) and root metadata files
// (e.g. /robots.txt, /sitemap.xml). Scoped so dynamic app routes containing
// dots or extensions (e.g. /admin/users/a@barq.com, /assets/server.txt) are
// still protected by the proxy.
const PUBLIC_STATIC_PATH =
  /^(?:\/(?:logos|images|icons|fonts|uploads)\/.+\.(?:png|jpe?g|gif|svg|webp|ico|avif|bmp|woff2?|ttf|eot|otf)|\/[^/]+\.(?:png|jpe?g|gif|svg|webp|ico|avif|bmp|txt|xml|json|webmanifest))$/i;

function hasSessionCookie(request: NextRequest): boolean {
  // Cookie name depends on the deployment scheme (see cookie-names.ts)
  return SESSION_COOKIE_NAMES.some(
    (name) => !!request.cookies.get(name)?.value,
  );
}

/**
 * Proxy function - runs on every request matching the config
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Extract or generate request tracing IDs
  const requestId = request.headers.get("x-request-id") || generateRequestId();
  const correlationId = request.headers.get("x-correlation-id") || requestId;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);
  requestHeaders.set("x-correlation-id", correlationId);

  const nextWithTracing = () => {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set("x-request-id", requestId);
    response.headers.set("x-correlation-id", correlationId);
    return response;
  };

  const redirectWithTracing = (url: URL) => {
    const response = NextResponse.redirect(url);
    response.headers.set("x-request-id", requestId);
    response.headers.set("x-correlation-id", correlationId);
    return response;
  };

  // Execute proxy logic within request context for any proxy-level logging
  return withRequestContext(
    {
      requestId,
      correlationId,
      path: pathname,
      method: request.method,
    },
    async () => {
      // API routes enforce their own auth (session, permission, or token secret).
      // A page-style login redirect would break token callers such as cron and events.
      // Public static files (e.g. /logos/*, /uploads/avatars/*, /robots.txt) must
      // stay reachable without a session; the image optimizer fetches them without cookies.
      if (pathname.startsWith("/api/") || PUBLIC_STATIC_PATH.test(pathname)) {
        return nextWithTracing();
      }

      // Allow public routes to pass through (/, /login, /register, /setup, /health, etc.).
      // Authenticated redirects from /, /login, and /register are handled after full
      // session validation so stale/expired cookies never cause redirect loops.
      if (isPublicRoute(pathname)) {
        return nextWithTracing();
      }

      // Check for session cookie (lightweight check)
      if (!hasSessionCookie(request)) {
        // User not authenticated - redirect to login with full return URL (path + query)
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.search = "";
        url.searchParams.set("from", `${pathname}${request.nextUrl.search}`);
        return redirectWithTracing(url);
      }

      // User has session cookie - allow request to proceed
      // Note: Full session validation happens in server components (template.tsx)
      return nextWithTracing();
    },
  );
}

/**
 * Configure which routes the proxy runs on
 *
 * Matcher excludes:
 * - Static files (_next/static)
 * - Image optimization (_next/image)
 * - Favicon (/favicon.ico)
 */
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico (root favicon file)
     */
    "/((?!_next/static|_next/image|favicon\\.ico$).*)",
  ],
};
