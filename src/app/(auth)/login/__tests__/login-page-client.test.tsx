// @vitest-environment jsdom

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { SILENT_SSO_ATTEMPTED_KEY } from "@/lib/auth/login-sso";

const mockReplace = vi.fn();
const mockPush = vi.fn();
const mockRefresh = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    refresh: mockRefresh,
  }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }),
}));

vi.mock("@/hooks/use-client-settings", () => ({
  useClientSetting: () => "true",
}));

const mockGetSession = vi.fn();
const mockSignInSocial = vi.fn();
const mockSignInEmail = vi.fn();

vi.mock("@/lib/auth/client", () => ({
  authClient: {
    getSession: (...args: unknown[]) => mockGetSession(...args),
    signIn: {
      social: (...args: unknown[]) => mockSignInSocial(...args),
      email: (...args: unknown[]) => mockSignInEmail(...args),
    },
    signOut: vi.fn(),
  },
}));

import { LoginPageClient } from "../LoginPageClient";

describe("LoginPageClient", () => {
  const locationReplaceSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockSearchParams = new URLSearchParams();
    window.history.replaceState({}, "", "/login");
    mockGetSession.mockResolvedValue({ data: null });
    mockSignInSocial.mockResolvedValue({
      data: {
        url: "https://login.microsoftonline.com/barq-tenant/oauth2/v2.0/authorize?state=abc",
        redirect: false,
      },
      error: null,
    });

    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...window.location,
        search: "",
        replace: locationReplaceSpy,
      },
    });
  });

  it("attempts silent SSO with prompt=none when configured and eligible", async () => {
    render(<LoginPageClient ssoConfigured silentSsoEligible />);

    await waitFor(() => {
      expect(mockSignInSocial).toHaveBeenCalledWith({
        provider: "microsoft",
        callbackURL: "/dashboard",
        errorCallbackURL: "/login?sso_silent=failed",
        disableRedirect: true,
      });
    });

    await waitFor(() => {
      expect(locationReplaceSpy).toHaveBeenCalledWith(
        "https://login.microsoftonline.com/barq-tenant/oauth2/v2.0/authorize?state=abc&prompt=none",
      );
    });
    expect(window.sessionStorage.getItem(SILENT_SSO_ATTEMPTED_KEY)).toBe("1");
  });

  it("stops silent SSO and renders login card if signIn.social fails", async () => {
    mockSignInSocial.mockResolvedValue({
      data: null,
      error: { message: "Provider misconfigured" },
    });

    render(<LoginPageClient ssoConfigured silentSsoEligible />);

    await waitFor(() => {
      expect(
        screen.getByText(/Automatic Microsoft sign-in could not complete/i),
      ).toBeInTheDocument();
    });
    expect(locationReplaceSpy).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Continue with Microsoft/i }),
    ).toBeInTheDocument();
  });

  it("skips silent SSO and auto-expands password form when method=password", async () => {
    mockSearchParams = new URLSearchParams("method=password");
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...window.location,
        search: "?method=password",
        replace: locationReplaceSpy,
      },
    });

    render(<LoginPageClient ssoConfigured silentSsoEligible />);

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText("you@example.com"),
      ).toBeInTheDocument();
    });
    expect(mockSignInSocial).not.toHaveBeenCalled();
  });

  it("tucks password form by default after silent SSO login_required fallback and expands on click", async () => {
    mockSearchParams = new URLSearchParams(
      "sso_silent=failed&error=login_required",
    );
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...window.location,
        search: "?sso_silent=failed&error=login_required",
        replace: locationReplaceSpy,
      },
    });

    render(<LoginPageClient ssoConfigured silentSsoEligible />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Continue with Microsoft/i }),
      ).toBeInTheDocument();
    });

    // Expected login_required should not show an error alert
    expect(
      screen.queryByText(/Automatic Microsoft sign-in could not complete/i),
    ).not.toBeInTheDocument();

    // Password form is collapsed by default
    expect(
      screen.queryByPlaceholderText("you@example.com"),
    ).not.toBeInTheDocument();

    // Expanding shows email/password fields
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Sign in with email & password/i }),
      );
    });
    expect(screen.getByPlaceholderText("you@example.com")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("••••••••")).toBeInTheDocument();
  });

  it("skips silent SSO and shows password form directly when SSO is not configured", async () => {
    render(<LoginPageClient ssoConfigured={false} silentSsoEligible={false} />);

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText("you@example.com"),
      ).toBeInTheDocument();
    });
    expect(mockSignInSocial).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /Continue with Microsoft/i }),
    ).not.toBeInTheDocument();
  });

  it("skips silent SSO and shows signed-out notice when logged_out=1", async () => {
    mockSearchParams = new URLSearchParams("logged_out=1");
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...window.location,
        search: "?logged_out=1",
        replace: locationReplaceSpy,
      },
    });

    render(<LoginPageClient ssoConfigured silentSsoEligible />);

    await waitFor(() => {
      expect(screen.getByText("You have been signed out.")).toBeInTheDocument();
    });
    expect(mockSignInSocial).not.toHaveBeenCalled();
  });
});
