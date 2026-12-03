import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const db = {
    person: { findFirst: vi.fn() },
    user: { findUnique: vi.fn(), delete: vi.fn() },
    account: { deleteMany: vi.fn() },
    session: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
  return {
    db,
    logger,
    options: { current: undefined as unknown },
  };
});

vi.mock("better-auth", () => ({
  betterAuth: (options: unknown) => {
    mocks.options.current = options;
    return {};
  },
}));
vi.mock("better-auth/adapters/prisma", () => ({ prismaAdapter: vi.fn() }));
vi.mock("better-auth/api", () => ({
  createAuthMiddleware: (fn: unknown) => fn,
  APIError: class extends Error {
    constructor(_status: string, options: { message: string }) {
      super(options.message);
    }
  },
}));
vi.mock("better-auth/plugins", () => ({
  lastLoginMethod: vi.fn(),
  twoFactor: vi.fn(),
}));
vi.mock("../plugins/next-cookies", () => ({ nextCookies: vi.fn() }));
vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: unknown) =>
      typeof token === "function"
        ? { prisma: { $extends: () => mocks.db } }
        : mocks.logger,
  }),
}));

import { getAuth } from "../better-auth";

type TestOptions = {
  databaseHooks: {
    session: {
      create: {
        before: (session: { userId: string; token: string }) => Promise<void>;
        after: (session: { userId: string; token: string }) => Promise<void>;
      };
    };
  };
  hooks: {
    after: (ctx: unknown) => Promise<unknown>;
  };
};

describe("Better Auth session safeguards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuth();
  });

  it("blocks creation for linked inactive users", async () => {
    mocks.db.person.findFirst.mockResolvedValue({
      isActive: false,
      isExcluded: false,
    });
    const options = mocks.options.current as TestOptions;
    await expect(
      options.databaseHooks.session.create.before({
        userId: "user-1",
        token: "session-1",
      }),
    ).rejects.toThrow("not permitted");
  });

  it("revokes a session if the person becomes excluded during creation", async () => {
    mocks.db.person.findFirst.mockResolvedValue({
      isActive: true,
      isExcluded: true,
    });
    const options = mocks.options.current as TestOptions;
    await expect(
      options.databaseHooks.session.create.after({
        userId: "user-1",
        token: "session-1",
      }),
    ).rejects.toThrow("not permitted");
    expect(mocks.db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", sessionToken: "session-1" },
    });
  });

  it("revokes a new session if its eligibility cannot be checked", async () => {
    mocks.db.person.findFirst.mockRejectedValue(
      new Error("database unavailable"),
    );
    const options = mocks.options.current as TestOptions;
    await expect(
      options.databaseHooks.session.create.after({
        userId: "user-1",
        token: "session-1",
      }),
    ).rejects.toThrow("database unavailable");
    expect(mocks.db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", sessionToken: "session-1" },
    });
  });

  it("does not delete an existing identity when Microsoft SSO is blocked", async () => {
    mocks.db.person.findFirst.mockResolvedValue(null);
    const options = mocks.options.current as TestOptions;
    await options.hooks.after({
      path: "/callback/microsoft",
      context: {
        newSession: {
          user: { id: "user-1", email: "person@barq.com" },
          session: { token: "session-1" },
        },
      },
      redirect: (url: string) => url,
    });
    expect(mocks.db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", sessionToken: "session-1" },
    });
    expect(mocks.db.user.delete).not.toHaveBeenCalled();
    expect(mocks.db.account.deleteMany).not.toHaveBeenCalled();
  });
});
