"use client";

/**
 * Demo Data Cleanup Panel
 *
 * Allows System Administrators to run a dry-run scan for untouched seeded
 * demo records (assets, persons, and dependent operational data) and
 * permanently remove them in a single transaction from the Admin UI.
 */

import { useState, useCallback } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  previewDemoDataCleanupAction,
  runDemoDataCleanupAction,
} from "@/interface-adapters/controllers/demo-data-cleanup.controller";
import type {
  DemoDataCleanupCounts,
  DemoDataCleanupPreview,
} from "@/core/repositories/demo-data-cleanup.repository.interface";

const CONFIRM_PHRASE = "CLEANUP DEMO DATA";

const COUNT_LABELS: Array<{
  key: keyof DemoDataCleanupCounts;
  label: string;
  action: "delete" | "unlink";
}> = [
  { key: "assets", label: "Demo Assets", action: "delete" },
  { key: "persons", label: "Demo Persons", action: "delete" },
  { key: "assetAssignments", label: "Asset Assignments", action: "delete" },
  { key: "stockMovements", label: "Stock Movements", action: "delete" },
  { key: "warranties", label: "Warranties", action: "delete" },
  {
    key: "maintenanceSchedules",
    label: "Maintenance Schedules",
    action: "delete",
  },
  { key: "maintenanceRecords", label: "Maintenance Records", action: "delete" },
  { key: "assetReservations", label: "Asset Reservations", action: "delete" },
  {
    key: "assetReservationConflicts",
    label: "Reservation Conflicts",
    action: "delete",
  },
  { key: "assetDisposals", label: "Asset Disposals", action: "delete" },
  { key: "disposalApprovals", label: "Disposal Approvals", action: "delete" },
  { key: "disposalDocuments", label: "Disposal Documents", action: "delete" },
  { key: "assetKitCheckouts", label: "Kit Checkouts", action: "delete" },
  {
    key: "assetKitCheckoutItems",
    label: "Kit Checkout Items",
    action: "delete",
  },
  {
    key: "verificationCampaigns",
    label: "Verification Campaigns",
    action: "delete",
  },
  { key: "verificationItems", label: "Verification Items", action: "delete" },
  {
    key: "verificationItemsUnlinked",
    label: "Other Campaign Asset Items",
    action: "delete",
  },
  { key: "serviceOwnerships", label: "Service Ownerships", action: "delete" },
  {
    key: "configurationItemsUnlinked",
    label: "Configuration Items",
    action: "unlink",
  },
  { key: "serviceAssetsUnlinked", label: "Service Assets", action: "unlink" },
  { key: "intuneDevicesUnlinked", label: "Intune Devices", action: "unlink" },
  {
    key: "dataOwnershipsUnlinked",
    label: "Data Ownerships",
    action: "unlink",
  },
];

export function DemoDataCleanupPanel() {
  const [preview, setPreview] = useState<DemoDataCleanupPreview | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  const [lastCleanupSummary, setLastCleanupSummary] = useState<string | null>(
    null,
  );

  const handleScan = useCallback(async () => {
    setIsScanning(true);
    try {
      const result = await previewDemoDataCleanupAction();
      if (result.success) {
        setPreview(result.data);
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error("Failed to scan seeded demo data");
    } finally {
      setIsScanning(false);
    }
  }, []);

  const handleApply = async () => {
    if (confirmInput.trim() !== CONFIRM_PHRASE) {
      toast.error(`Please type "${CONFIRM_PHRASE}" to confirm`);
      return;
    }

    setIsApplying(true);
    setShowConfirmDialog(false);
    setConfirmInput("");
    try {
      const result = await runDemoDataCleanupAction(CONFIRM_PHRASE);
      if (result.success) {
        toast.success(result.data.message);
        setLastCleanupSummary(result.data.message);
        await handleScan();
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error("Failed to clean up seeded demo data");
    } finally {
      setIsApplying(false);
    }
  };

  const nonZeroCounts = preview
    ? COUNT_LABELS.filter((item) => preview.counts[item.key] > 0)
    : [];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              Seeded Demo Data Cleanup
            </CardTitle>
            <CardDescription className="mt-1">
              Scan for untouched seeded demo assets, demo persons, and their
              dependent operational records, then remove them in a single
              transaction. Records linked to real users, Azure AD, or modified
              in production are automatically protected.
            </CardDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleScan}
              disabled={isScanning || isApplying}
            >
              {isScanning ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Search className="mr-2 h-4 w-4" />
              )}
              {preview ? "Re-scan Demo Data" : "Scan Demo Data"}
            </Button>
            {preview?.canApply && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setShowConfirmDialog(true)}
                disabled={isScanning || isApplying}
              >
                {isApplying ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Clean Up Demo Data
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {lastCleanupSummary && (
          <Alert>
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle>Last Cleanup Completed</AlertTitle>
            <AlertDescription>{lastCleanupSummary}</AlertDescription>
          </Alert>
        )}

        {!preview ? (
          <div className="bg-muted/40 text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
            Click <strong>Scan Demo Data</strong> to run a read-only dry run and
            inspect what will be deleted or preserved before making any changes.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Summary badges */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">
                  Matched Demo Assets
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {preview.matchedAssetTags.length}
                  <span className="text-muted-foreground text-sm font-normal">
                    {" "}
                    / {preview.totalConfiguredAssets}
                  </span>
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">
                  Matched Demo Persons
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {preview.matchedPersonEmails.length}
                  <span className="text-muted-foreground text-sm font-normal">
                    {" "}
                    / {preview.totalConfiguredPersons}
                  </span>
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">
                  Protected Assets (Skipped)
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {preview.protectedAssetTags.length}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">
                  Protected Persons (Skipped)
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {preview.protectedPersonEmails.length}
                </p>
              </div>
            </div>

            {/* Blockers */}
            {preview.blockers.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>
                  Cleanup Blocked by Production References
                </AlertTitle>
                <AlertDescription>
                  <p className="mb-2">
                    Demo persons are referenced by unexpected non-demo records.
                    Resolve these before running cleanup:
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {preview.blockers.map((blocker) => (
                      <li key={blocker.label}>
                        {blocker.label}: <strong>{blocker.count}</strong>
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {/* Empty / clean state */}
            {preview.matchedAssetTags.length === 0 &&
              preview.matchedPersonEmails.length === 0 && (
                <Alert>
                  <ShieldCheck className="h-4 w-4" />
                  <AlertTitle>No Untouched Demo Data Found</AlertTitle>
                  <AlertDescription>
                    There are no untouched seeded demo assets or demo persons
                    eligible for cleanup.
                  </AlertDescription>
                </Alert>
              )}

            {/* Planned counts breakdown */}
            {nonZeroCounts.length > 0 && (
              <div className="rounded-lg border p-4">
                <h4 className="mb-3 text-sm font-semibold">
                  Planned Cleanup Breakdown (Dry Run)
                </h4>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {nonZeroCounts.map((item) => (
                    <div
                      key={item.key}
                      className="bg-muted/30 flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                    >
                      <span>{item.label}</span>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            item.action === "delete"
                              ? "destructive"
                              : "secondary"
                          }
                          className="text-[10px]"
                        >
                          {item.action === "delete" ? "delete" : "unlink"}
                        </Badge>
                        <span className="font-mono font-medium">
                          {preview.counts[item.key]}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Protected records notice */}
            {(preview.protectedPersonEmails.length > 0 ||
              preview.protectedAssetTags.length > 0) && (
              <div className="bg-muted/30 space-y-2 rounded-lg border p-4 text-sm">
                <p className="font-medium">
                  Protected Candidates (will NOT be deleted)
                </p>
                {preview.protectedPersonEmails.length > 0 && (
                  <p className="text-muted-foreground text-xs">
                    <strong>Persons:</strong>{" "}
                    {preview.protectedPersonEmails.join(", ")}
                  </p>
                )}
                {preview.protectedAssetTags.length > 0 && (
                  <p className="text-muted-foreground text-xs">
                    <strong>Assets:</strong>{" "}
                    {preview.protectedAssetTags.join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>

      {/* Confirmation Dialog */}
      <AlertDialog
        open={showConfirmDialog}
        onOpenChange={(open) => {
          setShowConfirmDialog(open);
          if (!open) setConfirmInput("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Confirm Seeded Demo Data Cleanup
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{" "}
              <strong>{preview?.counts.assets ?? 0} demo asset(s)</strong>,{" "}
              <strong>{preview?.counts.persons ?? 0} demo person(s)</strong>,
              and their dependent demo records in a single transaction. This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="demo-cleanup-confirm">
              Type{" "}
              <code className="font-mono font-semibold">{CONFIRM_PHRASE}</code>{" "}
              to confirm
            </Label>
            <Input
              id="demo-cleanup-confirm"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={CONFIRM_PHRASE}
              autoComplete="off"
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isApplying}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleApply}
              disabled={isApplying || confirmInput.trim() !== CONFIRM_PHRASE}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isApplying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete Demo Data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
