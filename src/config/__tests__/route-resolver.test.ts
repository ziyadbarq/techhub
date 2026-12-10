import { describe, expect, it } from "vitest";
import {
  matchRoute,
  resolveActiveNavHref,
  resolveBreadcrumbs,
} from "../route-resolver";
import {
  buildRequestMenuChildren,
  getVisibleNavGroups,
  isNavItemSection,
  NEW_REQUEST_MENU_HREF,
} from "../navigation";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

describe("matchRoute", () => {
  it("matches static routes exactly", () => {
    const matched = matchRoute("/workflows/admin/forms");
    expect(matched?.route.path).toBe("/workflows/admin/forms");
    expect(matched?.params).toEqual({});
  });

  it("matches dynamic routes and extracts params", () => {
    const matched = matchRoute("/workflows/admin/forms/form-123/notifications");
    expect(matched?.route.path).toBe(
      "/workflows/admin/forms/[formId]/notifications",
    );
    expect(matched?.params).toEqual({ formId: "form-123" });
  });

  it("prefers static routes over dynamic routes", () => {
    const matched = matchRoute("/workflows/admin/forms/new");
    expect(matched?.route.path).toBe("/workflows/admin/forms/new");
  });

  it("matches catch-all routes like /docs/[...slug]", () => {
    const matched = matchRoute("/docs/guides/getting-started");
    expect(matched?.route.path).toBe("/docs/[...slug]");
    expect(matched?.params).toEqual({ slug: "guides/getting-started" });
  });
});

describe("resolveBreadcrumbs", () => {
  it("returns only Dashboard on /dashboard", () => {
    expect(resolveBreadcrumbs("/dashboard")).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: true },
    ]);
  });

  it("follows manifest parentRoute for rewritten /workflows/designer", () => {
    expect(resolveBreadcrumbs("/workflows/designer")).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      { label: "Workflows", path: "/workflows", isCurrent: false },
      { label: "Workflow Admin", path: "/workflows/admin", isCurrent: false },
      {
        label: "Workflow Designer",
        path: "/workflows/designer",
        isCurrent: true,
      },
    ]);
  });

  it("resolves deep dynamic parent chains and substitutes params", () => {
    expect(
      resolveBreadcrumbs("/workflows/admin/forms/abc123/notifications", {
        "/workflows/admin/forms/abc123": "VPN Access",
      }),
    ).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      { label: "Workflows", path: "/workflows", isCurrent: false },
      { label: "Workflow Admin", path: "/workflows/admin", isCurrent: false },
      { label: "Forms", path: "/workflows/admin/forms", isCurrent: false },
      {
        label: "VPN Access",
        path: "/workflows/admin/forms/abc123",
        isCurrent: false,
      },
      {
        label: "Notifications",
        path: "/workflows/admin/forms/abc123/notifications",
        isCurrent: true,
      },
    ]);
  });

  it("does not emit dead 404 links for non-routable intermediate segments like /intune or /maintenance", () => {
    expect(resolveBreadcrumbs("/intune/devices/dev-42")).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      { label: "Intune Devices", path: "/intune/devices", isCurrent: false },
      {
        label: "Intune Device Details",
        path: "/intune/devices/dev-42",
        isCurrent: true,
      },
    ]);

    expect(resolveBreadcrumbs("/maintenance/schedules")).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      {
        label: "Maintenance Schedules",
        path: "/maintenance/schedules",
        isCurrent: true,
      },
    ]);
  });

  it("applies dynamic label overrides on detail pages", () => {
    expect(
      resolveBreadcrumbs("/assets/BARQ-LT-042", {
        "/assets/BARQ-LT-042": "BARQ-LT-042",
      }),
    ).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      { label: "Assets", path: "/assets", isCurrent: false },
      { label: "BARQ-LT-042", path: "/assets/BARQ-LT-042", isCurrent: true },
    ]);
  });

  it("builds category query links for /docs routes", () => {
    expect(resolveBreadcrumbs("/docs/getting-started/overview")).toEqual([
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      { label: "Documentation", path: "/docs", isCurrent: false },
      {
        label: "Getting Started",
        path: "/docs?category=getting-started",
        isCurrent: false,
      },
      {
        label: "Overview",
        path: "/docs/getting-started/overview",
        isCurrent: true,
      },
    ]);
  });
});

describe("resolveActiveNavHref", () => {
  const workflowGroups = getVisibleNavGroups(
    [
      PERMISSIONS.WORKFLOWS_INBOX_VIEW,
      PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN,
      PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT,
      PERMISSIONS.WORKFLOWS_FORMS_VIEW,
      PERMISSIONS.WORKFLOWS_ACCESS_SERVICES_VIEW,
    ],
    { enabledFeatures: new Set(["WORKFLOW_ENGINE"]) },
  ).map((group) =>
    group.id === "workflows"
      ? {
          ...group,
          items: group.items.map((item) =>
            item.href === NEW_REQUEST_MENU_HREF
              ? {
                  ...item,
                  children: buildRequestMenuChildren(
                    [{ id: "form-1", name: "VPN Access", description: null }],
                    "ready",
                  ),
                }
              : item,
          ),
        }
      : group,
  );

  it("highlights Workflow Admin for rewritten /workflows/designer routes", () => {
    expect(resolveActiveNavHref("/workflows/designer", workflowGroups)).toBe(
      "/workflows/admin",
    );
    expect(
      resolveActiveNavHref("/workflows/designer/wf-1", workflowGroups),
    ).toBe("/workflows/admin");
  });

  it("picks the most specific nav item for /workflows/admin/access-services", () => {
    expect(
      resolveActiveNavHref("/workflows/admin/access-services", workflowGroups),
    ).toBe("/workflows/admin/access-services");
  });

  it("highlights the specific child form under New request, not Requests", () => {
    expect(
      resolveActiveNavHref("/workflows/requests/new/form-1", workflowGroups),
    ).toBe("/workflows/requests/new/form-1");
  });

  it("enforces path boundary in isNavItemSection to prevent false prefix matches", () => {
    expect(isNavItemSection("/admin", "/admin/users")).toBe(true);
    expect(isNavItemSection("/admin", "/admin-tools")).toBe(false);
  });
});
