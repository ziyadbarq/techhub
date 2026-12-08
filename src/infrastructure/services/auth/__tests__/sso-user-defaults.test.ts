import { describe, expect, it, vi } from "vitest";

import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuthMiddleware } from "better-auth/api";

import {
  ensureSsoUserDefaults,
  isMicrosoftCallback,
  repairActiveSsoUsers,
} from "../sso-user-defaults";

function fakeDb(state: {
  verified: boolean;
  roles: number;
  viewerExists?: boolean;
}) {
  return {
    user: {
      updateMany: vi.fn(async () => ({ count: state.verified ? 0 : 1 })),
    },
    userRole: {
      count: vi.fn(async () => state.roles),
      createMany: vi.fn(async () => ({ count: 1 })),
    },
    role: {
      findUnique: vi.fn(async () =>
        state.viewerExists === false ? null : { id: "role-viewer" },
      ),
    },
  };
}

describe("ensureSsoUserDefaults", () => {
  it("verifies the email and grants Viewer to a user with no role", async () => {
    const db = fakeDb({ verified: false, roles: 0 });
    const result = await ensureSsoUserDefaults(db, "u1", () => "new-id");

    expect(result).toEqual({ verifiedEmail: true, grantedViewer: true });
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", emailVerified: null },
      data: { emailVerified: expect.any(Date) },
    });
    expect(db.userRole.createMany).toHaveBeenCalledWith({
      data: [{ id: "new-id", userId: "u1", roleId: "role-viewer" }],
      skipDuplicates: true,
    });
  });

  it("leaves the roles of someone who already has one", async () => {
    const db = fakeDb({ verified: true, roles: 2 });
    const result = await ensureSsoUserDefaults(db, "u1", () => "new-id");

    expect(result).toEqual({ verifiedEmail: false, grantedViewer: false });
    expect(db.role.findUnique).not.toHaveBeenCalled();
    expect(db.userRole.createMany).not.toHaveBeenCalled();
  });

  it("grants nothing when the Viewer role doesn't exist", async () => {
    const db = fakeDb({ verified: true, roles: 0, viewerExists: false });
    const result = await ensureSsoUserDefaults(db, "u1", () => "new-id");

    expect(result.grantedViewer).toBe(false);
    expect(db.userRole.createMany).not.toHaveBeenCalled();
  });
});

describe("repairActiveSsoUsers", () => {
  it("verifies unverified active employees and grants Viewer to roleless ones", async () => {
    const db = {
      user: {
        updateMany: vi.fn(async () => ({ count: 4 })),
        findMany: vi.fn(async () => [{ id: "u1" }, { id: "u2" }]),
      },
      role: {
        findUnique: vi.fn(async () => ({ id: "role-viewer" })),
      },
      userRole: {
        createMany: vi.fn(async () => ({ count: 2 })),
      },
    };

    const result = await repairActiveSsoUsers(db, () => "cuid-1");
    expect(result).toEqual({ verifiedCount: 4, viewerGrantedCount: 2 });
    expect(db.userRole.createMany).toHaveBeenCalledWith({
      data: [
        { id: "cuid-1", userId: "u1", roleId: "role-viewer" },
        { id: "cuid-1", userId: "u2", roleId: "role-viewer" },
      ],
      skipDuplicates: true,
    });
  });
});

describe("isMicrosoftCallback", () => {
  it("matches the callback as Better Auth hands it to hooks", () => {
    // What hooks receive on GET /api/auth/callback/microsoft.
    expect(isMicrosoftCallback("/callback/:id", { id: "microsoft" })).toBe(
      true,
    );
  });

  it("still matches a literal callback path", () => {
    expect(isMicrosoftCallback("/callback/microsoft", undefined)).toBe(true);
  });

  it("ignores other providers and other routes", () => {
    expect(isMicrosoftCallback("/callback/:id", { id: "google" })).toBe(false);
    expect(isMicrosoftCallback("/sign-in/email", { id: "microsoft" })).toBe(
      false,
    );
    expect(isMicrosoftCallback("/sign-in/social", {})).toBe(false);
    expect(isMicrosoftCallback(undefined, undefined)).toBe(false);
  });
});

describe("isMicrosoftCallback with Better Auth itself", () => {
  it("is true in an after hook on the Microsoft callback", async () => {
    const seen: boolean[] = [];
    const auth = betterAuth({
      baseURL: "http://localhost:3000",
      secret: "test-secret-that-is-long-enough-for-better-auth",
      database: memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
      }),
      socialProviders: {
        microsoft: {
          clientId: "id",
          clientSecret: "secret",
          tenantId: "common",
        },
      },
      logger: { disabled: true },
      hooks: {
        after: createAuthMiddleware(async (ctx) => {
          seen.push(isMicrosoftCallback(ctx.path, ctx.params));
        }),
      },
    });

    await auth.handler(
      new Request(
        "http://localhost:3000/api/auth/callback/microsoft?error=access_denied&state=x",
      ),
    );

    expect(seen).toEqual([true]);
  });
});
