/**
 * Permissions Context
 * Provides centralized permission fetching to prevent duplicate API calls
 * All components should use usePermissionsContext() instead of independent fetching
 */

"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { useSessionContext } from "@/contexts/session-context";
import type { PermissionKey } from "@/core/domain/value-objects/permission-key";
import { useOptionalRolePreviewContext } from "./role-preview-context";

interface PermissionsContextValue {
  permissions: PermissionKey[];
  actualPermissions: PermissionKey[];
  isLoading: boolean;
  isError: boolean;
  hasNoPermissions: boolean;
  isPreviewing: boolean;
  previewRoleId: string | null;
  previewRoleName: string | null;
  hasPermission: (permission: PermissionKey) => boolean;
  hasAnyPermission: (permissions: PermissionKey[]) => boolean;
  hasAllPermissions: (permissions: PermissionKey[]) => boolean;
  refetch: () => Promise<void>;
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

interface PermissionsProviderProps {
  children: ReactNode;
}

/**
 * Provider that fetches permissions ONCE and shares with all consumers
 * Handles user session changes and refetch capability
 *
 * IMPORTANT: This provider should be placed after SessionProvider in the tree
 * to ensure user state is available for permission fetching.
 *
 * Benefits:
 * - Single /api/rbac/my-permissions call instead of multiple across components
 * - Reduces API calls from N components to 1
 * - Consistent permission state across all consumers
 */
export function PermissionsProvider({ children }: PermissionsProviderProps) {
  const { user, isPending } = useSessionContext();
  const userId = user?.id ?? null;
  const rolePreview = useOptionalRolePreviewContext();
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  // Whose permissions are loaded. Loading shows only until the first answer
  // for the signed-in user: the session is refetched whenever the browser
  // tab regains focus, and showing "loading" again then emptied the sidebar
  // and hid every permission-gated button until the answer came back.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const latestUserId = useRef(userId);
  const loadedForRef = useRef<string | null>(null);

  const fetchPermissions = useCallback(async () => {
    const forUser = latestUserId.current;
    if (!forUser) {
      setPermissions([]);
      loadedForRef.current = null;
      setLoadedFor(null);
      setIsError(false);
      return;
    }

    try {
      const response = await fetch("/api/rbac/my-permissions", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (latestUserId.current !== forUser) return; // signed-in user changed
      const next: PermissionKey[] = data.permissions || [];
      // Same permissions: keep the same array, so nothing re-renders.
      setPermissions((previous) =>
        sameList(previous, next) ? previous : next,
      );
      setIsError(false);
    } catch (_error) {
      if (latestUserId.current !== forUser) return;
      // A failed refresh keeps what was already loaded; only a failed first
      // load is an error.
      if (loadedForRef.current !== forUser) {
        setPermissions([]);
        setIsError(true);
      }
    } finally {
      if (latestUserId.current === forUser) {
        loadedForRef.current = forUser;
        setLoadedFor(forUser);
      }
    }
  }, []);

  // On sign-in, and silently each time the session is refetched (returning
  // to the tab), so a role change made by an admin still arrives without a
  // reload — and changes nothing on screen when the permissions are the same.
  useEffect(() => {
    latestUserId.current = userId;
    if (!isPending) fetchPermissions();
  }, [fetchPermissions, isPending, userId, user]);

  const isLoading = isPending || (userId !== null && loadedFor !== userId);

  const effectivePermissions = rolePreview?.previewPermissions ?? permissions;
  const hasNoEffectivePermissions = effectivePermissions.length === 0;

  const hasPermission = useCallback(
    (permission: PermissionKey): boolean => {
      return effectivePermissions.includes(permission);
    },
    [effectivePermissions],
  );

  const hasAnyPermission = useCallback(
    (perms: PermissionKey[]): boolean => {
      return perms.some((p) => effectivePermissions.includes(p));
    },
    [effectivePermissions],
  );

  const hasAllPermissions = useCallback(
    (perms: PermissionKey[]): boolean => {
      return perms.every((p) => effectivePermissions.includes(p));
    },
    [effectivePermissions],
  );

  return (
    <PermissionsContext.Provider
      value={{
        permissions: effectivePermissions,
        actualPermissions: permissions,
        isLoading,
        isError,
        hasNoPermissions: hasNoEffectivePermissions,
        isPreviewing: rolePreview?.isPreviewing ?? false,
        previewRoleId: rolePreview?.previewRoleId ?? null,
        previewRoleName: rolePreview?.previewRoleName ?? null,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
        refetch: fetchPermissions,
      }}
    >
      {children}
    </PermissionsContext.Provider>
  );
}

/**
 * Hook to access permissions from context
 * Must be used within PermissionsProvider
 */
export function usePermissionsContext(): PermissionsContextValue {
  const context = useContext(PermissionsContext);
  if (!context) {
    throw new Error(
      "usePermissionsContext must be used within PermissionsProvider",
    );
  }
  return context;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}
