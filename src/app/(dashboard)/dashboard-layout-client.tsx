"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { ErrorBoundary } from "@/components/error-boundary";
import { GlobalLoading } from "@/components/global-loading";
import { CommandPaletteProvider } from "@/components/search/command-palette-provider";
import { BreadcrumbProvider } from "@/contexts/breadcrumb-context";
import { FeatureFlagsProvider } from "@/contexts/feature-flags-context";
import { PermissionsProvider } from "@/contexts/permissions-context";
import { RolePreviewProvider } from "@/contexts/role-preview-context";
import { SessionProvider } from "@/contexts/session-context";
import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import { SidebarSkeleton } from "@/components/layout/sidebar/SidebarSkeleton";
import { HeaderSkeleton } from "@/components/layout/HeaderSkeleton";

export function DashboardLayoutClient({
  children,
  initialEnabledFeatures,
}: {
  children: ReactNode;
  initialEnabledFeatures?: string[];
}) {
  const pathname = usePathname();
  const hideSidebar = pathname?.startsWith("/docs");

  const isDocsPage = pathname?.startsWith("/docs");

  // Printable documents (asset delivery note) stay inside the dashboard so
  // the shell and its providers are not torn down and rebuilt on the way
  // back, but render without app chrome or a scroll container, so "Print"
  // captures only the sheet.
  const isPrintPage = pathname?.endsWith("/delivery-note") ?? false;

  // The window scrolls, not <main>: no overflow here, or <main> becomes the
  // container `position: sticky` measures against — one that never scrolls
  // — and nothing on a page (side panels, docs navigation) could stay in
  // view while scrolling.
  const mainClasses = isPrintPage
    ? "flex-1 bg-neutral-200 py-6 print:bg-white print:py-0"
    : isDocsPage
      ? "flex-1 bg-muted/40"
      : "flex-1 bg-muted/40 p-4 md:p-6 lg:p-8";

  return (
    <ErrorBoundary>
      <SessionProvider>
        <UserPreferencesProvider>
          <RolePreviewProvider>
            <PermissionsProvider>
              <FeatureFlagsProvider
                initialEnabledFeatures={initialEnabledFeatures}
              >
                <BreadcrumbProvider>
                  <CommandPaletteProvider>
                    <div className="bg-background relative flex min-h-screen">
                      {/* Sidebar with Suspense for non-blocking load */}
                      {!hideSidebar && !isPrintPage ? (
                        <Suspense fallback={<SidebarSkeleton />}>
                          <Sidebar />
                        </Suspense>
                      ) : null}

                      {/* Main Content Area */}
                      <div className="flex min-h-screen flex-1 flex-col">
                        {/* Header with Suspense for non-blocking load */}
                        {!isPrintPage && (
                          <Suspense fallback={<HeaderSkeleton />}>
                            <Header />
                          </Suspense>
                        )}

                        {/* Page Content */}
                        <main className={mainClasses}>
                          <Suspense fallback={<GlobalLoading />}>
                            {children}
                          </Suspense>
                        </main>
                      </div>
                    </div>
                  </CommandPaletteProvider>
                </BreadcrumbProvider>
              </FeatureFlagsProvider>
            </PermissionsProvider>
          </RolePreviewProvider>
        </UserPreferencesProvider>
      </SessionProvider>
    </ErrorBoundary>
  );
}
