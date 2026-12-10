/**
 * DatePicker: the value is a YYYY-MM-DD string shown in the user's dateFormat,
 * clearing emits an empty string, and `clearable={false}` hides the clear
 * control for required fields.
 *
 * @vitest-environment jsdom
 */

import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DatePicker } from "@/components/ui/date-picker";

vi.mock("@/contexts/user-preferences-context", () => ({
  useDateFormat: () => ({ dateFormat: "dd/MM/yyyy" }),
}));

describe("DatePicker", () => {
  it("shows the selected day in the user's date format", () => {
    render(<DatePicker value="2026-12-09" onChange={vi.fn()} />);

    expect(screen.getByText("09/12/2026")).toBeInTheDocument();
  });

  it("shows the placeholder when there is no value", () => {
    render(
      <DatePicker
        value={undefined}
        onChange={vi.fn()}
        placeholder="Pick one"
      />,
    );

    expect(screen.getByText("Pick one")).toBeInTheDocument();
  });

  it("emits an empty string when the clear control is used", () => {
    const onChange = vi.fn();
    render(<DatePicker value="2026-12-09" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Clear date" }));

    expect(onChange).toHaveBeenCalledWith("");
  });

  it("hides the clear control when clearable is false", () => {
    render(
      <DatePicker value="2026-12-09" onChange={vi.fn()} clearable={false} />,
    );

    expect(
      screen.queryByRole("button", { name: "Clear date" }),
    ).not.toBeInTheDocument();
  });
});
