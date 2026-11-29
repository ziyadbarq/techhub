/**
 * PermissionsProvider: loading shows once per signed-in user. A session
 * refetch (the browser refetches it on returning to the tab) refreshes the
 * permissions in the background — it must not show loading again, which
 * emptied the sidebar and hid permission-gated buttons until the answer came.
 *
 * @vitest-environment jsdom
 */

import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  PermissionsProvider,
  usePermissionsContext,
} from "@/contexts/permissions-context";

const session = vi.hoisted(() => ({
  value: {
    user: { id: "u1" } as { id: string } | null,
    session: null,
    isPending: false,
    error: null,
  },
}));

vi.mock("@/contexts/session-context", () => ({
  useSessionContext: () => session.value,
}));
vi.mock("@/contexts/role-preview-context", () => ({
  useOptionalRolePreviewContext: () => null,
}));

const states: string[] = [];

function Probe() {
  const { isLoading, isError, permissions } = usePermissionsContext();
  const state = isLoading
    ? "loading"
    : isError
      ? "error"
      : permissions.join(",") || "none";
  states.push(state);
  return <div data-testid="state">{state}</div>;
}

const tree = () => (
  <PermissionsProvider>
    <Probe />
  </PermissionsProvider>
);

function respond(permissions: string[] | null) {
  vi.mocked(fetch).mockResolvedValueOnce(
    permissions
      ? new Response(JSON.stringify({ permissions }), { status: 200 })
      : new Response("{}", { status: 500 }),
  );
}

describe("PermissionsProvider", () => {
  beforeEach(() => {
    states.length = 0;
    session.value = {
      user: { id: "u1" },
      session: null,
      isPending: false,
      error: null,
    };
    vi.stubGlobal("fetch", vi.fn());
  });

  it("loads once, then refreshes silently when the session is refetched", async () => {
    respond(["A", "B"]);
    const view = render(tree());
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("A,B"),
    );

    // Returning to the tab: same person, new user object.
    respond(["A", "B", "C"]);
    states.length = 0;
    session.value = { ...session.value, user: { id: "u1" } };
    view.rerender(tree());
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("A,B,C"),
    );

    expect(states).not.toContain("loading");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps the loaded permissions when a refresh fails", async () => {
    respond(["A"]);
    const view = render(tree());
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("A"),
    );

    respond(null);
    states.length = 0;
    session.value = { ...session.value, user: { id: "u1" } };
    await act(async () => {
      view.rerender(tree());
    });

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("state")).toHaveTextContent("A");
    expect(states).not.toContain("loading");
    expect(states).not.toContain("error");
  });

  it("shows loading again for a different user", async () => {
    respond(["A"]);
    const view = render(tree());
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("A"),
    );

    respond(["Z"]);
    states.length = 0;
    session.value = { ...session.value, user: { id: "u2" } };
    view.rerender(tree());
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("Z"),
    );

    expect(states[0]).toBe("loading");
  });

  it("reports an error when the first load fails", async () => {
    respond(null);
    render(tree());
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("error"),
    );
  });
});
