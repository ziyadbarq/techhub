// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listSettings: vi.fn(),
  checkRestart: vi.fn(),
}));

vi.mock("@/hooks/use-permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));
vi.mock(
  "@/interface-adapters/controllers/settings/settings.controller",
  () => ({
    listSettingsAction: mocks.listSettings,
    checkRestartCapabilityAction: mocks.checkRestart,
    updateSettingsBulkAction: vi.fn(),
    restartApplicationAction: vi.fn(),
  }),
);
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("../settings-page-view", () => ({
  SettingsPageView: ({
    restartNeeded,
    formValues,
    onValueChange,
  }: {
    restartNeeded: boolean;
    formValues: Record<string, string | null>;
    onValueChange: (key: string, value: string) => void;
  }) => (
    <div>
      <p>{restartNeeded ? "pending" : "applied"}</p>
      <p>{formValues.LOG_LEVEL}</p>
      <button onClick={() => onValueChange("LOG_LEVEL", "editing")}>
        Edit
      </button>
    </div>
  ),
}));

import { SettingsPageClient } from "../settings-page-client";

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("restart status refresh", () => {
  it("clears the indicator after a restart without losing unsaved edits", async () => {
    vi.useFakeTimers();
    let pending = true;
    mocks.checkRestart.mockResolvedValue({
      success: true,
      data: { canRestart: false },
    });
    mocks.listSettings.mockImplementation(async () => ({
      success: true,
      data: {
        settings: [
          {
            key: "LOG_LEVEL",
            tab: "general",
            value: "debug",
            isEditable: true,
            isSecret: false,
            source: "database",
            hasValue: true,
            pendingRestart: pending,
          },
        ],
      },
    }));

    await act(async () => {
      render(<SettingsPageClient />);
    });
    expect(screen.getByText("pending")).toBeTruthy();
    fireEvent.click(screen.getByText("Edit"));
    expect(screen.getByText("editing")).toBeTruthy();

    pending = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(screen.getByText("applied")).toBeTruthy();
    expect(screen.getByText("editing")).toBeTruthy();
  });
});
