// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-client-settings", () => ({
  useClientSetting: () => "true",
}));
// Starting the sign-in navigates away: the promise never settles here.
vi.mock("@/lib/auth/client", () => ({
  authClient: {
    signIn: { social: vi.fn(() => new Promise(() => {})) },
    signOut: vi.fn(),
  },
}));

import { MicrosoftSignInButton } from "../microsoft-sign-in-button";

function pageShow(persisted: boolean) {
  const event = new Event("pageshow");
  Object.defineProperty(event, "persisted", { value: persisted });
  window.dispatchEvent(event);
}

describe("MicrosoftSignInButton", () => {
  it("is usable again when Safari restores the page after leaving for Microsoft", async () => {
    render(<MicrosoftSignInButton callbackURL="/dashboard" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
    });
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.getByRole("button")).toHaveTextContent(
      "Connecting to Microsoft…",
    );

    // An ordinary load doesn't reset it…
    act(() => pageShow(false));
    expect(screen.getByRole("button")).toBeDisabled();

    // …a page restored from the back/forward cache does.
    act(() => pageShow(true));
    expect(screen.getByRole("button")).toBeEnabled();
    expect(screen.getByRole("button")).toHaveTextContent(
      "Continue with Microsoft",
    );
  });
});
