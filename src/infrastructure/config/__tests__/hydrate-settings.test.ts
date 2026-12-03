import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const connect = vi.fn();
  const query = vi.fn();
  const end = vi.fn();
  const client = vi.fn(function MockClient() {
    return {
      connect,
      query,
      end,
    };
  });
  const decrypt = vi.fn((value: string) => `decrypted:${value}`);

  return {
    connect,
    query,
    end,
    client,
    decrypt,
  };
});

vi.mock("pg", () => ({
  Client: mocks.client,
}));

vi.mock("@/lib/auth/encryption", () => ({
  decrypt: mocks.decrypt,
}));

import {
  getHydratedSettingVersions,
  hydrateSettingsIntoEnv,
} from "../hydrate-settings";

const originalEnv = { ...process.env };
const updatedAt = new Date("2026-01-02T03:04:05.000Z");

describe("hydrateSettingsIntoEnv", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      DATABASE_URL:
        "postgresql://user:password@localhost:5432/test?schema=public",
    };

    delete process.env.LOG_LEVEL;
    delete process.env.MICROSOFT_CLIENT_SECRET;
    delete process.env.NEXT_PUBLIC_ENABLE_MS_AUTH;

    mocks.connect.mockResolvedValue(undefined);
    mocks.query.mockResolvedValue({
      rows: [
        { key: "LOG_LEVEL", value: "debug", isEncrypted: false, updatedAt },
        {
          key: "MICROSOFT_CLIENT_SECRET",
          value: "ciphertext",
          isEncrypted: true,
          updatedAt,
        },
        {
          key: "NEXT_PUBLIC_ENABLE_MS_AUTH",
          value: "true",
          isEncrypted: false,
          updatedAt,
        },
      ],
    });
    mocks.end.mockResolvedValue(undefined);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("hydrates only restart-required settings and decrypts encrypted values", async () => {
    const hydrated = await hydrateSettingsIntoEnv();

    expect(mocks.client).toHaveBeenCalledWith({
      connectionString: process.env.DATABASE_URL,
    });
    expect(mocks.query).toHaveBeenCalledWith(
      'SELECT "key", "value", "isEncrypted", "updatedAt" AT TIME ZONE \'UTC\' AS "updatedAt" FROM "system_settings" WHERE "key" = ANY($1::text[])',
      [expect.arrayContaining(["LOG_LEVEL", "MICROSOFT_CLIENT_SECRET"])],
    );
    expect(process.env.LOG_LEVEL).toBe("debug");
    expect(process.env.MICROSOFT_CLIENT_SECRET).toBe("decrypted:ciphertext");
    expect(process.env.NEXT_PUBLIC_ENABLE_MS_AUTH).toBeUndefined();
    expect(getHydratedSettingVersions()).toEqual({
      LOG_LEVEL: updatedAt.toISOString(),
      MICROSOFT_CLIENT_SECRET: updatedAt.toISOString(),
    });
    expect(hydrated).toBe(2);
  });

  it("tracks resets but does not mark failed decryptions as applied", async () => {
    mocks.decrypt.mockImplementationOnce(() => {
      throw new Error("decryption failed");
    });
    mocks.query.mockResolvedValue({
      rows: [
        { key: "LOG_LEVEL", value: null, isEncrypted: false, updatedAt },
        {
          key: "MICROSOFT_CLIENT_SECRET",
          value: "ciphertext",
          isEncrypted: true,
          updatedAt,
        },
      ],
    });

    await hydrateSettingsIntoEnv();

    expect(getHydratedSettingVersions()).toEqual({
      LOG_LEVEL: updatedAt.toISOString(),
    });
  });

  it("does not retain an earlier snapshot if hydration fails", async () => {
    await hydrateSettingsIntoEnv();
    mocks.query.mockRejectedValueOnce(new Error("database unavailable"));

    await hydrateSettingsIntoEnv();

    expect(getHydratedSettingVersions()).toEqual({});
  });
});
