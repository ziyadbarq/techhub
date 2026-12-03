import { afterEach, describe, expect, it, vi } from "vitest";

import { SystemSetting } from "@/core/domain/entities/system-setting.entity";
import { SettingsPresenter } from "@/interface-adapters/presenters/settings/settings.presenter";
import { ListSettingsUseCase } from "../list-settings.use-case";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("setting values", () => {
  it("returns non-secret values and only masked suffixes for secrets", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://app.example.test");
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@host/database");
    vi.stubEnv("ENCRYPTION_KEY", "abc");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    vi.stubEnv("MICROSOFT_CLIENT_SECRET", "editable-secret");

    const repository = {
      findAll: vi.fn().mockResolvedValue([
        SystemSetting.fromPersistence({
          id: "setting-id",
          key: "AZURE_EMAIL_CLIENT_SECRET",
          value: "saved-secret-5432",
          isEncrypted: true,
          updatedBy: null,
          updatedByEmail: null,
          updatedAt: new Date(),
          createdAt: new Date(),
        }),
      ]),
    };
    const config = { getHydratedSettingVersions: vi.fn().mockReturnValue({}) };
    const logger = {
      debug: vi.fn(),
      withTiming: vi.fn(
        async (_operation: string, fn: () => Promise<unknown>) => fn(),
      ),
    };
    const useCase = new ListSettingsUseCase(
      repository as never,
      config as never,
      logger as never,
    );

    const result = await useCase.execute();
    const settings = SettingsPresenter.toDTOList(result.settings);
    const setting = (key: string) => settings.find((item) => item.key === key);

    expect(setting("BETTER_AUTH_URL")?.value).toBe("https://app.example.test");
    expect(setting("DATABASE_URL")?.value).toBe("••••••••base");
    expect(setting("ENCRYPTION_KEY")?.value).toBe("••••••••");
    expect(setting("BETTER_AUTH_SECRET")?.hasValue).toBe(false);
    expect(setting("MICROSOFT_CLIENT_SECRET")?.value).toBe("••••••••cret");
    expect(setting("AZURE_EMAIL_CLIENT_SECRET")?.value).toBe("••••••••5432");
    expect(JSON.stringify(result)).not.toContain("user:password");
    expect(JSON.stringify(settings)).not.toContain("editable-secret");
    expect(JSON.stringify(settings)).not.toContain("saved-secret-5432");
  });

  it("tracks saved updates and resets against each applied version", async () => {
    const updatedAt = new Date("2026-01-02T03:04:05.000Z");
    const makeSetting = (key: string, value: string | null) =>
      SystemSetting.fromPersistence({
        id: key,
        key,
        value,
        isEncrypted: false,
        updatedBy: null,
        updatedByEmail: null,
        updatedAt,
        createdAt: updatedAt,
      });
    const repository = {
      findAll: vi
        .fn()
        .mockResolvedValue([
          makeSetting("LOG_LEVEL", "debug"),
          makeSetting("AUTH_DEBUG_LOGS", null),
          makeSetting("NEXT_PUBLIC_APP_URL", "https://app.example.test"),
        ]),
    };
    const config = {
      getHydratedSettingVersions: vi.fn().mockReturnValue({}),
    };
    const logger = {
      debug: vi.fn(),
      withTiming: vi.fn(
        async (_operation: string, fn: () => Promise<unknown>) => fn(),
      ),
    };
    const useCase = new ListSettingsUseCase(
      repository as never,
      config as never,
      logger as never,
    );
    const pending = async (key: string) =>
      (await useCase.execute()).settings.find((s) => s.definition.key === key)
        ?.pendingRestart;

    expect(await pending("LOG_LEVEL")).toBe(true);
    expect(await pending("AUTH_DEBUG_LOGS")).toBe(true);
    expect(await pending("NEXT_PUBLIC_APP_URL")).toBe(false);

    config.getHydratedSettingVersions.mockReturnValue({
      LOG_LEVEL: updatedAt.toISOString(),
      AUTH_DEBUG_LOGS: updatedAt.toISOString(),
    });
    expect(await pending("LOG_LEVEL")).toBe(false);
    expect(await pending("AUTH_DEBUG_LOGS")).toBe(false);

    config.getHydratedSettingVersions.mockReturnValue({
      LOG_LEVEL: new Date("2026-01-02T03:04:06.000Z").toISOString(),
    });
    expect(await pending("LOG_LEVEL")).toBe(true);
  });
});
