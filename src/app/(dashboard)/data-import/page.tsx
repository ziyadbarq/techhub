import { DataImportWizard } from "@/components/data-import/DataImportWizard";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireFeatureAndPermission } from "@/lib/features/feature-permission-guard";

export const dynamic = "force-dynamic";

export default async function DataImportPage() {
  await requireFeatureAndPermission(
    "DATA_IMPORT",
    PERMISSIONS.DATA_IMPORT_MANAGE,
    "/data-import",
  );
  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <header className="space-y-2 border-b pb-5">
        <h1 className="text-2xl font-semibold">Data Import</h1>
        <p className="text-muted-foreground text-sm">
          Import people, assets, CMDB items, licenses, contracts, and more from
          Excel or CSV.
        </p>
      </header>
      <DataImportWizard />
    </div>
  );
}
