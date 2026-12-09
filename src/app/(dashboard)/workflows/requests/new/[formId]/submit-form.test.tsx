/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubmitRequestForm } from "./submit-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/workflows/form-renderer", () => ({
  FormRenderer: ({
    onVisibleFieldsChange,
    onServiceManagerRequirementChange,
  }: {
    onVisibleFieldsChange: (keys: string[]) => void;
    onServiceManagerRequirementChange?: (
      byField: Record<string, boolean>,
    ) => void;
  }) => {
    useEffect(
      () => onVisibleFieldsChange(["manager"]),
      [onVisibleFieldsChange],
    );
    useEffect(
      () => onServiceManagerRequirementChange?.({ service: true }),
      [onServiceManagerRequirementChange],
    );
    return null;
  },
}));

const schema = {
  fields: [
    {
      key: "manager",
      label: "Manager",
      type: "SYSTEM_FIELD",
      required: true,
      position: 0,
      config: { systemField: "REQUESTER_MANAGER_NAME" },
    },
  ],
};

describe("requester information submission", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal("fetch", vi.fn());
    push.mockReset();
  });

  it("allows a populated required manager without sending it as an answer", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ requestId: "request" }), { status: 200 }),
    );
    render(
      <SubmitRequestForm
        formId="form"
        schema={schema}
        users={[]}
        systemFieldValues={{ REQUESTER_MANAGER_NAME: "Line Manager" }}
      />,
    );
    expect(screen.queryByText("1/1")).not.toBeNull();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Submit request" })[1],
    );
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(fetch).toHaveBeenCalledWith(
      "/api/workflow/requests",
      expect.objectContaining({
        body: JSON.stringify({ formId: "form", fieldValues: {} }),
      }),
    );
  });

  it("explains that missing requester information needs an administrator", () => {
    render(
      <SubmitRequestForm
        formId="form"
        schema={schema}
        users={[]}
        systemFieldValues={{}}
      />,
    );
    expect(screen.queryByText("0/1")).not.toBeNull();
    const button = screen.getAllByRole("button", { name: "Submit request" })[1];
    // Said before pressing anything, and the button stays off.
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button);
    expect(
      screen.getAllByText(
        "Required requester information is unavailable: Manager. Contact your administrator.",
      ).length,
    ).toBeGreaterThan(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("blocks submission when the chosen service requires a line manager and none is assigned", () => {
    render(
      <SubmitRequestForm
        formId="form"
        schema={{ fields: [] }}
        users={[]}
        systemFieldValues={{}}
        lineManagerRequirement={{
          kind: "when_service_requires",
          serviceFieldKeys: ["service"],
        }}
      />,
    );
    const button = screen.getAllByRole("button", { name: "Submit request" })[1];
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getAllByText(
        "You cannot submit this request because you do not have an active line manager assigned in your profile. Contact your administrator.",
      ).length,
    ).toBeGreaterThan(0);
  });
});
