import { describe, expect, it, vi } from "vitest";

import { ensureSsoUserDefaults } from "../sso-user-defaults";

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
