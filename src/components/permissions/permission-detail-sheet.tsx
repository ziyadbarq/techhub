"use client";

import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ExternalLink, Loader2, Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { getPermissionRolesAction } from "@/interface-adapters/controllers/permission.controller";
import type { PermissionDTO } from "@/interface-adapters/presenters/permission.presenter";
import type { RoleDTO } from "@/interface-adapters/presenters/role.presenter";

import { CopyableCodeCell } from "@/components/ui/data-table";

interface PermissionDetailSheetProps {
  permission: PermissionDTO | null;
  onOpenChange: (open: boolean) => void;
}

interface RolesState {
  permissionName: string | null;
  roles: RoleDTO[];
  error: string | null;
}

export function PermissionDetailSheet({
  permission,
  onOpenChange,
}: PermissionDetailSheetProps) {
  const permissionName = permission?.name ?? null;
  const [rolesState, setRolesState] = React.useState<RolesState>({
    permissionName: null,
    roles: [],
    error: null,
  });

  React.useEffect(() => {
    if (!permissionName) return;
    let cancelled = false;

    const loadRoles = async () => {
      try {
        const result = await getPermissionRolesAction(permissionName);
        if (cancelled) return;
        setRolesState(
          result.success
            ? { permissionName, roles: result.data, error: null }
            : { permissionName, roles: [], error: result.error },
        );
      } catch {
        if (!cancelled) {
          setRolesState({
            permissionName,
            roles: [],
            error: "Failed to load roles for this permission",
          });
        }
      }
    };

    void loadRoles();
    return () => {
      cancelled = true;
    };
  }, [permissionName]);

  const isCurrent =
    permissionName !== null && rolesState.permissionName === permissionName;
  const loading = permissionName !== null && !isCurrent;
  const roles = isCurrent ? rolesState.roles : [];
  const error = isCurrent ? rolesState.error : null;

  return (
    <Sheet open={permission !== null} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        {permission && (
          <>
            <SheetHeader className="border-b px-6 py-5 text-left">
              <SheetTitle className="pr-8">{permission.displayName}</SheetTitle>
              <SheetDescription>
                {permission.description || "No description provided."}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <section className="space-y-2">
                <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Permission key
                </h4>
                <CopyableCodeCell
                  value={permission.name}
                  label="permission key"
                />
              </section>

              <section className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-muted/30 rounded-lg border p-3">
                  <div className="text-muted-foreground text-[11px] uppercase">
                    Resource
                  </div>
                  <div className="mt-1 font-medium capitalize">
                    {permission.resource.replace(/-/g, " ")}
                  </div>
                </div>
                <div className="bg-muted/30 rounded-lg border p-3">
                  <div className="text-muted-foreground text-[11px] uppercase">
                    Action
                  </div>
                  <div className="mt-1 font-medium capitalize">
                    {permission.action.replace(/:/g, " ")}
                  </div>
                </div>
                <div className="bg-muted/30 rounded-lg border p-3">
                  <div className="text-muted-foreground text-[11px] uppercase">
                    Type
                  </div>
                  <div className="mt-1">
                    <Badge
                      variant="outline"
                      className="text-muted-foreground gap-1 font-normal"
                    >
                      <Lock className="h-3 w-3" />
                      System
                    </Badge>
                  </div>
                </div>
                <div className="bg-muted/30 rounded-lg border p-3">
                  <div className="text-muted-foreground text-[11px] uppercase">
                    Created
                  </div>
                  <div className="mt-1 font-medium">
                    {format(new Date(permission.createdAt), "MMM d, yyyy")}
                  </div>
                </div>
              </section>

              <section className="space-y-2.5">
                <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Granted to roles
                  {!loading && !error ? ` (${roles.length})` : ""}
                </h4>

                {loading ? (
                  <div className="text-muted-foreground flex items-center gap-2 text-sm">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading roles...
                  </div>
                ) : error ? (
                  <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                    {error}
                  </div>
                ) : roles.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No roles grant this permission yet.
                  </p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {roles.map((role) => (
                      <li key={role.id}>
                        <Link
                          href={`/admin/roles/${encodeURIComponent(role.name)}`}
                          className="hover:bg-muted/50 flex items-center justify-between gap-3 px-3 py-2.5 text-sm transition-colors"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {role.displayName}
                            </span>
                            <span className="text-muted-foreground block truncate font-mono text-xs">
                              {role.name}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {!role.isActive && (
                              <Badge variant="secondary">Inactive</Badge>
                            )}
                            <ExternalLink className="text-muted-foreground h-3.5 w-3.5" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
