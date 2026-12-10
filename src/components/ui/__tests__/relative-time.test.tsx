/**
 * RelativeTime: server/hydration render shows the absolute time (no
 * mismatch), mounted renders show a relative label that refreshes every
 * minute, and the shared interval is released when the last instance unmounts.
 *
 * @vitest-environment jsdom
 */

import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RelativeTime } from "@/components/ui/relative-time";
import * as dateFormat from "@/lib/utils/date-format";

vi.mock("@/contexts/user-preferences-context", () => ({
  useDateFormat: () => ({
    formatDateTime: (d: Date) =>
      dateFormat.formatDateTime(d, { timeZone: "UTC" }),
    formatDateTimeWithTz: (d: Date) =>
      dateFormat.formatDateTimeWithTz(d, { timeZone: "UTC" }),
    formatRelativeTime: (d: Date, compact?: boolean) =>
      dateFormat.formatRelativeTime(d, { compact }),
  }),
}));

const NOW = new Date("2026-12-10T10:00:00.000Z");

describe("RelativeTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders the absolute time on the server (no relative label)", () => {
    const fiveMinutesAgo = new Date(NOW.getTime() - 5 * 60_000);
    const markup = renderToStaticMarkup(
      <RelativeTime value={fiveMinutesAgo} compact />,
    );

    expect(markup).not.toContain("ago");
    expect(markup).toContain(
      dateFormat.formatDateTime(fiveMinutesAgo, { timeZone: "UTC" }),
    );
  });

  it("shows a compact relative label after mount and refreshes each minute", () => {
    const fiveMinutesAgo = new Date(NOW.getTime() - 5 * 60_000);
    render(<RelativeTime value={fiveMinutesAgo} compact />);

    expect(screen.getByText("5m ago")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(10 * 60_000);
    });

    expect(screen.getByText("15m ago")).toBeInTheDocument();
  });

  it("exposes the full timestamp as a tooltip on the <time> element", () => {
    const value = new Date(NOW.getTime() - 60_000);
    const { container } = render(<RelativeTime value={value} />);

    const time = container.querySelector("time");
    expect(time).toHaveAttribute("dateTime", value.toISOString());
    expect(time).toHaveAttribute(
      "title",
      dateFormat.formatDateTimeWithTz(value, { timeZone: "UTC" }),
    );
  });

  it("renders a dash for missing or invalid values", () => {
    render(<RelativeTime value={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("releases the shared interval when the last instance unmounts", () => {
    const { unmount } = render(<RelativeTime value={NOW} />);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
