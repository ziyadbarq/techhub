/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SearchableRows } from "../list-controls";

const rows = Array.from({ length: 30 }, (_, i) => ({
  key: `s${i}`,
  text: i === 27 ? "VPN Remote access" : `Service ${i}`,
  row: (
    <tr>
      <td>{i === 27 ? "VPN Remote access" : `Service ${i}`}</td>
    </tr>
  ),
}));

const table = () =>
  render(<SearchableRows rows={rows} head={null} colSpan={1} />);

describe("SearchableRows", () => {
  it("shows a page of 25 and moves to the next", () => {
    table();
    expect(screen.getAllByRole("row")).toHaveLength(25);
    expect(screen.getByText("Showing 1–25 of 30")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(screen.getAllByRole("row")).toHaveLength(5);
    expect(screen.getByText("VPN Remote access")).toBeTruthy();
  });

  it("finds a row that isn't on the first page", () => {
    table();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "vpn" },
    });
    expect(screen.getAllByRole("row")).toHaveLength(1);
    expect(
      screen.getByText("Showing 1–1 of 1 (filtered from 30)"),
    ).toBeTruthy();
  });

  it("says when nothing matches", () => {
    table();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText("No matches.")).toBeTruthy();
    expect(screen.getByText("No matches in 30")).toBeTruthy();
  });
});
