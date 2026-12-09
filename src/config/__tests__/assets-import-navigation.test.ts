import { describe, expect, it } from "vitest";
import { getVisibleNavGroups } from "../navigation";
import { getRouteProtection } from "../protected-routes";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

describe("Import entry points", () => {
  it("shows Data Import in the sidebar for users who manage data imports", () => {
    const groups = getVisibleNavGroups([PERMISSIONS.DATA_IMPORT_MANAGE], {
      enabledFeatures: new Set(["DATA_IMPORT"]),
    });
    const entries = groups.flatMap((group) => group.items);
    expect(entries.filter((item) => item.href === "/data-import")).toHaveLength(
      1,
    );
    expect(entries.find((item) => item.href === "/data-import")?.title).toBe(
      "Data Import",
    );
  });

  it("shows Data Import in the sidebar for asset creators when DATA_IMPORT is enabled", () => {
    const groups = getVisibleNavGroups(
      [PERMISSIONS.ASSETS_VIEW, PERMISSIONS.ASSETS_CREATE],
      { enabledFeatures: new Set(["ASSETS", "DATA_IMPORT"]) },
    );
    expect(
      groups
        .flatMap((group) => group.items)
        .some((item) => item.href === "/data-import"),
    ).toBe(true);
  });

  it("does not show Data Import to users with only Assets view permission", () => {
    const groups = getVisibleNavGroups([PERMISSIONS.ASSETS_VIEW], {
      enabledFeatures: new Set(["ASSETS", "DATA_IMPORT"]),
    });
    expect(
      groups
        .flatMap((group) => group.items)
        .some((item) => item.href === "/data-import"),
    ).toBe(false);
  });

  it("does not show Data Import when the DATA_IMPORT feature is disabled", () => {
    const groups = getVisibleNavGroups(
      [PERMISSIONS.DATA_IMPORT_MANAGE, PERMISSIONS.ASSETS_CREATE],
      { enabledFeatures: new Set(["ASSETS"]) },
    );
    expect(
      groups
        .flatMap((group) => group.items)
        .some((item) => item.href === "/data-import"),
    ).toBe(false);
  });

  it("protects the universal import hub with data import management or Assets create", () => {
    expect(getRouteProtection("/data-import")?.requiredPermissions).toEqual([
      PERMISSIONS.DATA_IMPORT_MANAGE,
      PERMISSIONS.ASSETS_CREATE,
    ]);
  });

  it("protects Assets bulk import with Assets create permission", () => {
    expect(getRouteProtection("/assets/import")?.requiredPermissions).toEqual([
      PERMISSIONS.ASSETS_CREATE,
    ]);
  });
});
