/**
 * What every Microsoft sign-in guarantees about the user, whichever way their
 * account came to exist (first sign-in, or created earlier by an admin, the
 * access-service picker or the forms script):
 *
 * - Their email is verified: Microsoft just authenticated it. An account
 *   created ahead of sign-in starts unverified, and linking Microsoft to it
 *   doesn't update the flag on its own.
 * - They have at least the Viewer role (the employee baseline). Someone with
 *   any role already keeps exactly what an administrator gave them.
 *
 * Idempotent: safe on every sign-in, and when two run at once.
 */

export const DEFAULT_SSO_ROLE = "viewer";

export interface SsoDefaultsResult {
  verifiedEmail: boolean;
  grantedViewer: boolean;
}

interface Db {
  user: {
    updateMany(args: {
      where: { id: string; emailVerified: null };
      data: { emailVerified: Date };
    }): Promise<{ count: number }>;
  };
  userRole: {
    count(args: { where: { userId: string } }): Promise<number>;
    createMany(args: {
      data: Array<{ id: string; userId: string; roleId: string }>;
      skipDuplicates: boolean;
    }): Promise<{ count: number }>;
  };
  role: {
    findUnique(args: {
      where: { name: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
}

export async function ensureSsoUserDefaults(
  db: Db,
  userId: string,
  newId: () => string,
): Promise<SsoDefaultsResult> {
  const verified = await db.user.updateMany({
    where: { id: userId, emailVerified: null },
    data: { emailVerified: new Date() },
  });

  let grantedViewer = false;
  if ((await db.userRole.count({ where: { userId } })) === 0) {
    const viewer = await db.role.findUnique({
      where: { name: DEFAULT_SSO_ROLE },
      select: { id: true },
    });
    if (viewer) {
      const created = await db.userRole.createMany({
        data: [{ id: newId(), userId, roleId: viewer.id }],
        skipDuplicates: true,
      });
      grantedViewer = created.count > 0;
    }
  }

  return { verifiedEmail: verified.count > 0, grantedViewer };
}

/**
 * Whether an auth hook is running for the Microsoft sign-in callback.
 *
 * Better Auth hands hooks the route's pattern as `ctx.path`
 * ("/callback/:id") and the provider in `ctx.params.id`, so the path alone
 * never names Microsoft. Matching "/callback/microsoft" in the path (what
 * this used to do) was always false: none of the Microsoft-only steps ran.
 * The literal path is still accepted in case a version passes the URL.
 */
export function isMicrosoftCallback(
  path: string | undefined,
  params: unknown,
): boolean {
  const p = path ?? "";
  if (p.includes("/callback/microsoft")) return true;
  const id =
    params && typeof params === "object"
      ? (params as { id?: unknown }).id
      : undefined;
  return p.startsWith("/callback") && id === "microsoft";
}

export interface RepairSsoUsersResult {
  verifiedCount: number;
  viewerGrantedCount: number;
}

interface RepairDb {
  user: {
    updateMany(args: {
      where: Record<string, unknown>;
      data: { emailVerified: Date };
    }): Promise<{ count: number }>;
    findMany(args: {
      where: Record<string, unknown>;
      select: { id: true };
    }): Promise<Array<{ id: string }>>;
  };
  role: {
    findUnique(args: {
      where: { name: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
  userRole: {
    createMany(args: {
      data: Array<{ id: string; userId: string; roleId: string }>;
      skipDuplicates: boolean;
    }): Promise<{ count: number }>;
  };
}

/**
 * Backfill existing active employee accounts linked to a Person record:
 * 1. Marks emailVerified for active linked users where emailVerified is null.
 * 2. Grants the Viewer role to active linked users who currently have 0 roles.
 */
export async function repairActiveSsoUsers(
  db: RepairDb,
  newId: () => string,
): Promise<RepairSsoUsersResult> {
  const verified = await db.user.updateMany({
    where: {
      emailVerified: null,
      person: { is: { isActive: true, isExcluded: false } },
    },
    data: { emailVerified: new Date() },
  });

  let viewerGrantedCount = 0;
  const rolelessUsers = await db.user.findMany({
    where: {
      roles: { none: {} },
      person: { is: { isActive: true, isExcluded: false } },
    },
    select: { id: true },
  });

  if (rolelessUsers.length > 0) {
    const viewer = await db.role.findUnique({
      where: { name: "viewer" },
      select: { id: true },
    });
    if (viewer) {
      const created = await db.userRole.createMany({
        data: rolelessUsers.map((u) => ({
          id: newId(),
          userId: u.id,
          roleId: viewer.id,
        })),
        skipDuplicates: true,
      });
      viewerGrantedCount = created.count;
    }
  }

  return {
    verifiedCount: verified.count,
    viewerGrantedCount,
  };
}
