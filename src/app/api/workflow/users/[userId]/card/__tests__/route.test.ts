import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireFeature,
  mockIsFeatureEnabled,
  mockGetCurrentUserId,
  mockHasPermission,
  mockUserFindUnique,
  mockPersonFindUnique,
} = vi.hoisted(() => ({
  mockRequireFeature: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
  mockGetCurrentUserId: vi.fn(),
  mockHasPermission: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockPersonFindUnique: vi.fn(),
}));

vi.mock("@/lib/features/server", () => ({
  requireFeature: mockRequireFeature,
  isFeatureEnabled: mockIsFeatureEnabled,
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: mockGetCurrentUserId,
}));
vi.mock("@/lib/permissions/server", () => ({
  hasPermission: mockHasPermission,
}));
vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: () => ({
      user: { findUnique: mockUserFindUnique },
      person: { findUnique: mockPersonFindUnique },
    }),
  }),
}));

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { GET } from "../route";

describe("GET /api/workflow/users/[userId]/card", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireFeature.mockResolvedValue(undefined);
    mockIsFeatureEnabled.mockResolvedValue(true);
    mockGetCurrentUserId.mockResolvedValue("viewer-1");
  });

  it("returns quick user details without profileUrl for non-admins", async () => {
    mockHasPermission.mockResolvedValue(false);
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      name: "Abdullah",
      email: "abdullah@barq.com",
      person: {
        id: "person-1",
        firstName: "Abdullah",
        lastName: "Alzuwayed",
        email: "abdullah@barq.com",
        title: "Staff Engineer",
        department: "Engineering",
        isActive: true,
        orgUnit: { name: "Platform" },
      },
    });

    const res = await GET(
      new NextRequest("http://localhost/api/workflow/users/user-1/card"),
      { params: Promise.resolve({ userId: "user-1" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      name: "Abdullah Alzuwayed",
      email: "abdullah@barq.com",
      title: "Staff Engineer",
      department: "Engineering",
      isActive: true,
      hasPerson: true,
      profileUrl: null,
    });
  });

  it("includes profileUrl only when caller has USERS_MANAGE and PERSONS_VIEW", async () => {
    mockHasPermission.mockImplementation((perm: string) =>
      Promise.resolve(
        perm === PERMISSIONS.USERS_MANAGE || perm === PERMISSIONS.PERSONS_VIEW,
      ),
    );
    mockUserFindUnique.mockResolvedValue({
      id: "user-1",
      name: "Abdullah",
      email: "abdullah@barq.com",
      person: {
        id: "person-1",
        firstName: "Abdullah",
        lastName: "Alzuwayed",
        email: "abdullah@barq.com",
        title: "Staff Engineer",
        department: null,
        isActive: true,
        orgUnit: { name: "Platform" },
      },
    });

    const res = await GET(
      new NextRequest("http://localhost/api/workflow/users/user-1/card"),
      { params: Promise.resolve({ userId: "user-1" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.department).toBe("Platform");
    expect(body.profileUrl).toBe("/persons/person-1");
  });

  it("supports ?by=person lookup for managers without a User account yet", async () => {
    mockHasPermission.mockResolvedValue(false);
    mockPersonFindUnique.mockResolvedValue({
      id: "person-2",
      firstName: "Abdulrahman",
      lastName: "Manager",
      email: "mgr@barq.com",
      title: "VP Engineering",
      department: "Technology",
      isActive: true,
      orgUnit: { name: "Technology" },
    });

    const res = await GET(
      new NextRequest(
        "http://localhost/api/workflow/users/person-2/card?by=person",
      ),
      { params: Promise.resolve({ userId: "person-2" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      name: "Abdulrahman Manager",
      email: "mgr@barq.com",
      title: "VP Engineering",
      department: "Technology",
      isActive: true,
      hasPerson: true,
      profileUrl: null,
    });
  });
});
