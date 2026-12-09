/**
 * Demo Data Cleanup Repository Interface
 *
 * Identifies exact untouched seeded demo records (assets, persons, and their
 * dependent operational records) and removes them transactionally while
 * protecting any records that were modified or linked to real users/production data.
 */

export interface DemoDataCleanupCounts {
  persons: number;
  assets: number;
  assetAssignments: number;
  assetKitCheckoutItems: number;
  assetKitCheckouts: number;
  assetReservationConflicts: number;
  assetReservations: number;
  auditLogs: number;
  configurationItemsUnlinked: number;
  dataOwnershipsUnlinked: number;
  disposalApprovals: number;
  disposalDocuments: number;
  assetDisposals: number;
  intuneDevicesUnlinked: number;
  maintenanceRecords: number;
  maintenanceSchedules: number;
  serviceAssetsUnlinked: number;
  serviceOwnerships: number;
  stockMovements: number;
  verificationItems: number;
  verificationItemsUnlinked: number;
  verificationCampaigns: number;
  warranties: number;
}

export interface DemoDataCleanupBlocker {
  label: string;
  count: number;
}

export interface DemoDataCleanupPreview {
  totalConfiguredPersons: number;
  totalConfiguredAssets: number;
  matchedPersonEmails: string[];
  matchedAssetTags: string[];
  protectedPersonEmails: string[];
  protectedAssetTags: string[];
  counts: DemoDataCleanupCounts;
  blockers: DemoDataCleanupBlocker[];
  canApply: boolean;
}

export interface DemoDataCleanupResult {
  deletedPersonEmails: string[];
  deletedAssetTags: string[];
  protectedPersonEmails: string[];
  protectedAssetTags: string[];
  counts: DemoDataCleanupCounts;
}

export interface IDemoDataCleanupRepository {
  /**
   * Dry-run scan: finds exact demo records, protected candidates,
   * planned cleanup counts, and any unexpected restrict blockers.
   */
  preview(): Promise<DemoDataCleanupPreview>;

  /**
   * Validates no unexpected restrict references exist, then permanently
   * deletes matched demo records and unlinks non-demo references in a transaction.
   */
  execute(): Promise<DemoDataCleanupResult>;
}
