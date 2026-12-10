import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
const mockPrisma = vi.hoisted(() => ({
  session: { findUnique: vi.fn() },
}));
vi.mock("@/lib/di/get-prisma", () => ({
  getPrisma: () => mockPrisma,
}));

import { getSession } from "@/lib/auth/session";
const prisma = mockPrisma;
import { getMicrosoftRequestAccess } from "../microsoft-request-access";

const mockSession = vi.mocked(getSession);
const mockFind = vi.mocked(prisma.session.findUnique);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("Microsoft SSO requirement for dashboard form submission", () => {
  it("denies anonymous sessions", async () => {
    mockSession.mockResolvedValue({ session: null, user: null });
    expect(await getMicrosoftRequestAccess()).toEqual({
      authenticated: false,
      allowed: false,
    });
    expect(mockFind).not.toHaveBeenCalled();
  });

  it("denies an email session even if that user previously linked Microsoft", async () => {
    mockSession.mockResolvedValue({
      session: { id: "email-session" },
      user: { id: "u1" },
    } as never);
    mockFind.mockResolvedValue({
      userId: "u1",
      authProvider: null,
      expires: new Date(Date.now() + 60000),
    } as never);
    expect((await getMicrosoftRequestAccess()).allowed).toBe(false);
  });

  it("denies a session belonging to another user", async () => {
    mockSession.mockResolvedValue({
      session: { id: "token" },
      user: { id: "u1" },
    } as never);
    mockFind.mockResolvedValue({
      userId: "u2",
      authProvider: "microsoft",
      expires: new Date(Date.now() + 60000),
    } as never);
    expect((await getMicrosoftRequestAccess()).allowed).toBe(false);
  });

  it("denies an expired Microsoft session", async () => {
    mockSession.mockResolvedValue({
      session: { id: "token" },
      user: { id: "u1" },
    } as never);
    mockFind.mockResolvedValue({
      userId: "u1",
      authProvider: "microsoft",
      expires: new Date(Date.now() - 60000),
    } as never);
    expect((await getMicrosoftRequestAccess()).allowed).toBe(false);
  });

  it("accepts only a current Microsoft-authenticated session", async () => {
    mockSession.mockResolvedValue({
      session: { id: "token" },
      user: { id: "u1" },
    } as never);
    mockFind.mockResolvedValue({
      userId: "u1",
      authProvider: "microsoft",
      expires: new Date(Date.now() + 60000),
    } as never);
    expect(await getMicrosoftRequestAccess()).toEqual({
      authenticated: true,
      allowed: true,
    });
    expect(mockFind).toHaveBeenCalledWith({
      where: { id: "token" },
      select: { userId: true, expires: true, authProvider: true },
    });
  });
});
