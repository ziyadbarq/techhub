// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { SettingResponseDTO } from "@/interface-adapters/dtos/settings/settings.dto";
import { SettingsEnvironmentTab } from "../settings-environment-tab";
import { SettingsFormField } from "../settings-form-field";

describe("SettingsEnvironmentTab", () => {
  it("shows configured values and retains the not-set state", () => {
    const base: SettingResponseDTO = {
      key: "BETTER_AUTH_URL",
      label: "Better Auth URL",
      description: "Auth URL",
      tab: "environment",
      valueType: "string",
      value: "https://app.example.test",
      isSecret: false,
      isEditable: false,
      requiresRestart: false,
      source: "env",
      updatedBy: null,
      updatedByEmail: null,
      updatedAt: null,
      hasValue: true,
      pendingRestart: false,
    };
    render(
      <SettingsEnvironmentTab
        settings={[
          base,
          {
            ...base,
            key: "ENCRYPTION_KEY",
            label: "Encryption Key",
            isSecret: true,
            value: "••••••••1234",
          },
          {
            ...base,
            key: "SPRING_PROFILE",
            label: "Spring Profile",
            value: null,
            source: "not-set",
            hasValue: false,
          },
        ]}
      />,
    );

    expect(screen.getByText("https://app.example.test")).toBeTruthy();
    expect(screen.getByText("••••••••1234")).toBeTruthy();
    expect(screen.getByText("Not Set")).toBeTruthy();
  });

  describe("editable secret settings", () => {
    it("shows a masked suffix as a placeholder without populating the input", () => {
      const onChange = vi.fn();
      const setting: SettingResponseDTO = {
        key: "MICROSOFT_CLIENT_SECRET",
        label: "Microsoft Client Secret",
        description: "Client secret",
        tab: "authentication",
        valueType: "secret",
        value: "••••••••1234",
        isSecret: true,
        isEditable: true,
        requiresRestart: true,
        source: "env",
        updatedBy: null,
        updatedByEmail: null,
        updatedAt: null,
        hasValue: true,
        pendingRestart: false,
      };

      render(
        <SettingsFormField
          setting={setting}
          value={null}
          isDirty={false}
          disabled={false}
          onChange={onChange}
        />,
      );

      const input = screen.getByPlaceholderText("••••••••1234");
      expect((input as HTMLInputElement).value).toBe("");
      expect(onChange).not.toHaveBeenCalled();
      fireEvent.change(input, { target: { value: "new-secret" } });
      expect(onChange).toHaveBeenCalledWith(
        "MICROSOFT_CLIENT_SECRET",
        "new-secret",
      );
    });

    it("only shows the restart badge while a saved change is pending", () => {
      const setting: SettingResponseDTO = {
        key: "MICROSOFT_CLIENT_SECRET",
        label: "Microsoft Client Secret",
        description: "Client secret",
        tab: "authentication",
        valueType: "secret",
        value: "••••••••1234",
        isSecret: true,
        isEditable: true,
        requiresRestart: true,
        source: "database",
        updatedBy: null,
        updatedByEmail: null,
        updatedAt: null,
        hasValue: true,
        pendingRestart: true,
      };
      const props = {
        setting,
        value: null,
        isDirty: false,
        disabled: false,
        onChange: vi.fn(),
      };
      const { rerender } = render(<SettingsFormField {...props} />);
      expect(screen.getByText("Restart required")).toBeTruthy();

      rerender(
        <SettingsFormField
          {...props}
          setting={{ ...setting, pendingRestart: false }}
        />,
      );
      expect(screen.queryByText("Restart required")).toBeNull();
    });
  });
});
