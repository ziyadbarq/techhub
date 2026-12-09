import { describe, expect, it } from "vitest";
import { getVisibleNavGroups } from "../navigation";
import { getRouteProtection } from "../protected-routes";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

describe("Data Import entry points", () => {
  it("shows Data Import in the sidebar for users with data-import:manage", () => {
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

  it("does not show Data Import without data-import:manage", () => {
    const groups = getVisibleNavGroups([PERMISSIONS.ASSETS_CREATE], {
      enabledFeatures: new Set(["DATA_IMPORT", "ASSETS"]),
    });
    expect(
      groups
        .flatMap((group) => group.items)
        .some((item) => item.href === "/data-import"),
    ).toBe(false);
  });

  it("does not show Data Import when DATA_IMPORT feature is disabled", () => {
    const groups = getVisibleNavGroups([PERMISSIONS.DATA_IMPORT_MANAGE], {
      enabledFeatures: new Set(["ASSETS"]),
    });
    expect(
      groups
        .flatMap((group) => group.items)
        .some((item) => item.href === "/data-import"),
    ).toBe(false);
  });

  it("protects the import page with data-import:manage", () => {
    expect(getRouteProtection("/data-import")?.requiredPermissions).toEqual([
      PERMISSIONS.DATA_IMPORT_MANAGE,
    ]);
  });
});
