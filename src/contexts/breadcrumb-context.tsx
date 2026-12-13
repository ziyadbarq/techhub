"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

interface BreadcrumbContextValue {
  overrides: Readonly<Record<string, string>>;
  setOverride: (path: string, label: string) => void;
  clearOverride: (path: string) => void;
}

const BreadcrumbContext = React.createContext<BreadcrumbContextValue | null>(
  null,
);

export function BreadcrumbProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [overrides, setOverrides] = React.useState<Record<string, string>>({});

  const setOverride = React.useCallback((path: string, label: string) => {
    setOverrides((prev) =>
      prev[path] === label ? prev : { ...prev, [path]: label },
    );
  }, []);

  const clearOverride = React.useCallback((path: string) => {
    setOverrides((prev) => {
      if (!(path in prev)) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
  }, []);

  const value = React.useMemo(
    () => ({ overrides, setOverride, clearOverride }),
    [overrides, setOverride, clearOverride],
  );

  return (
    <BreadcrumbContext.Provider value={value}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

export function useBreadcrumbOverrides(): Readonly<Record<string, string>> {
  const context = React.useContext(BreadcrumbContext);
  return context?.overrides ?? EMPTY_OVERRIDES;
}

const EMPTY_OVERRIDES: Readonly<Record<string, string>> = {};

/**
 * Override the breadcrumb label for the current route (or a specific ancestor path).
 * Automatically cleans up on unmount.
 */
export function useBreadcrumbLabel(
  label: string | null | undefined,
  path?: string,
): void {
  const context = React.useContext(BreadcrumbContext);
  const setOverride = context?.setOverride;
  const clearOverride = context?.clearOverride;
  const pathname = usePathname();
  const targetPath = path ?? pathname;

  React.useEffect(() => {
    if (!setOverride || !clearOverride || !targetPath || !label) return;
    setOverride(targetPath, label);
    return () => {
      clearOverride(targetPath);
    };
  }, [setOverride, clearOverride, targetPath, label]);
}

/**
 * Drop-in client helper so Server Components can set dynamic breadcrumb labels
 * (e.g. entity name, asset tag, form title) without converting the page to a client component.
 */
export function PageBreadcrumbLabel({
  label,
  path,
}: {
  label: string | null | undefined;
  path?: string;
}) {
  useBreadcrumbLabel(label, path);
  return null;
}
