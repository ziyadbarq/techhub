/**
 * Persons Page Client Component
 * Combines directory features (table, cards, org chart) with CRUD operations
 * Supports viewing and managing active/disabled users
 */

"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  Table,
  LayoutGrid,
  Network,
  Plus,
  Users,
  UserX,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import type { EmployeeDirectoryDTO } from "@/interface-adapters/presenters/employee-directory.presenter";
import {
  listEmployeeDirectoryAction,
  getDirectoryFilterOptionsAction,
} from "@/interface-adapters/controllers/employee-directory.controller";
import {
  deletePersonAction,
  togglePersonExclusionAction,
} from "@/interface-adapters/controllers/person.controller";
import {
  enqueueUsersFromGraphSyncAction,
  getPersonSyncDefaultsAction,
  getUserSyncJobStatusAction,
} from "@/interface-adapters/controllers/microsoft-graph.controller";
import { DirectorySearch } from "@/components/employee-directory/directory-search";
import {
  DirectoryFilters,
  ActiveFilterPills,
} from "@/components/employee-directory/directory-filters";
import { TableView } from "./views/table-view";
import { CardGridView } from "./views/card-grid-view";
import dynamic from "next/dynamic";

const OrgChartView = dynamic(
  () =>
    import("@/components/employee-directory/views/org-chart-view").then(
      (m) => m.OrgChartView,
    ),
  { ssr: false },
);
import { ReportingChainDialog } from "@/components/employee-directory/reporting-chain-dialog";
import { PersonForm } from "./person-form";
import { DeleteConfirmDialog } from "./delete-confirm-dialog";
import { usePermissions } from "@/hooks/use-permissions";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

interface FilterOption {
  id: string;
  name: string;
  code?: string | null;
}

interface PersonsPageClientProps {
  initialPersons: EmployeeDirectoryDTO[];
  initialTotal: number;
  canManagePersons?: boolean;
}

type ViewType = "table" | "cards" | "orgchart";
type StatusFilter = "active" | "excluded";

export function PersonsPageClient({
  initialPersons,
  initialTotal,
  canManagePersons = false,
}: PersonsPageClientProps) {
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission(PERMISSIONS.PERSONS_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.PERSONS_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.PERSONS_DELETE);
  const canSync = hasPermission(PERMISSIONS.PERSONS_SYNC);

  // Data state
  const [persons, setPersons] =
    useState<EmployeeDirectoryDTO[]>(initialPersons);
  const [total, setTotal] = useState(initialTotal);
  const [excludedCount, setExcludedCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isTogglingExclusion, setIsTogglingExclusion] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncJobId, setSyncJobId] = useState<string | null>(null);
  const [syncLabel, setSyncLabel] = useState("Queued");

  // View state
  const [activeView, setActiveView] = useState<ViewType>("table");

  // Status filter state (active/disabled users)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);

  // Filter options
  const [departments, setDepartments] = useState<FilterOption[]>([]);
  const [locations, setLocations] = useState<FilterOption[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);

  // CRUD state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPerson, setEditingPerson] =
    useState<EmployeeDirectoryDTO | null>(null);
  const [deletingPerson, setDeletingPerson] =
    useState<EmployeeDirectoryDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Reporting chain dialog state
  const [selectedPerson, setSelectedPerson] =
    useState<EmployeeDirectoryDTO | null>(null);
  const [isChainDialogOpen, setIsChainDialogOpen] = useState(false);

  // Load filter options on mount
  useEffect(() => {
    async function loadFilterOptions() {
      try {
        const result = await getDirectoryFilterOptionsAction();
        if (result.success) {
          setDepartments(result.data.departments);
          setLocations(result.data.locations);
        }
      } catch (_error) {
        // Silently fail, filters will just be empty
      } finally {
        setOptionsLoaded(true);
      }
    }
    loadFilterOptions();
  }, []);

  // Track if this is initial mount
  const isInitialMount = useRef(true);

  // Ref for scrolling to chart view
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  // Reload data based on current status filter
  const reloadData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      // When viewing excluded users, filter by isExcluded: true
      // When viewing active users, filter by isExcluded: false and isActive: true
      const result = await listEmployeeDirectoryAction({
        search: searchQuery || undefined,
        orgUnitIds:
          selectedDepartments.length > 0 ? selectedDepartments : undefined,
        locationIds:
          selectedLocations.length > 0 ? selectedLocations : undefined,
        isActive: statusFilter === "active" ? true : undefined,
        isExcluded: statusFilter === "excluded" ? true : false,
        take: 500,
      });

      if (requestId !== requestIdRef.current) return;

      if (result.success) {
        setPersons(result.data.employees);
        setTotal(result.data.total);
      } else {
        toast.error(result.error);
      }
    } catch (_error) {
      if (requestId === requestIdRef.current) {
        toast.error("Failed to load persons");
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [searchQuery, selectedDepartments, selectedLocations, statusFilter]);

  // Load excluded count for badge
  const loadExcludedCount = useCallback(async () => {
    try {
      const result = await listEmployeeDirectoryAction({
        isExcluded: true,
        take: 1,
      });
      if (result.success) {
        setExcludedCount(result.data.total);
      }
    } catch {
      // Silently fail
    }
  }, []);

  useEffect(() => {
    if (!syncJobId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      try {
        const status = await getUserSyncJobStatusAction(syncJobId);
        if (cancelled) return;
        if (!status.success) {
          toast.error(status.error);
        } else if (status.data.state === "completed") {
          toast.success("Microsoft Graph sync completed");
          void reloadData();
          void loadExcludedCount();
        } else if (status.data.state === "failed") {
          toast.error(status.data.error || "Microsoft Graph sync failed");
        } else {
          setSyncLabel(
            status.data.workerAvailable === false
              ? "Worker unavailable"
              : status.data.state === "active"
                ? `Syncing ${status.data.progress}%`
                : status.data.queuePaused
                  ? "Queue paused"
                  : status.data.state === "delayed"
                    ? "Retry scheduled"
                    : "Queued",
          );
          timer = setTimeout(check, 5000);
          return;
        }
      } catch {
        if (cancelled) return;
        toast.error(
          "Unable to check sync status; inspect the worker dashboard",
        );
      }
      setSyncJobId(null);
      setIsSyncing(false);
    };
    void check();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [syncJobId, reloadData, loadExcludedCount]);

  // Load excluded count on mount
  useEffect(() => {
    loadExcludedCount();
  }, [loadExcludedCount]);

  // Reload when filters change
  useEffect(() => {
    // Skip initial mount since we have initialPersons (only for active filter)
    if (isInitialMount.current && statusFilter === "active") {
      isInitialMount.current = false;
      return;
    }

    // If status filter changed to excluded, always reload
    if (statusFilter === "excluded") {
      reloadData();
      return;
    }

    // If no filters and viewing active, reset to initial data
    if (
      !searchQuery &&
      selectedDepartments.length === 0 &&
      selectedLocations.length === 0 &&
      statusFilter === "active"
    ) {
      setPersons(initialPersons);
      setTotal(initialTotal);
      return;
    }

    reloadData();
  }, [
    searchQuery,
    selectedDepartments,
    selectedLocations,
    statusFilter,
    initialPersons,
    initialTotal,
    reloadData,
  ]);

  // Filter handlers
  const handleRemoveDepartment = useCallback((id: string) => {
    setSelectedDepartments((prev) => prev.filter((d) => d !== id));
  }, []);

  const handleRemoveLocation = useCallback((id: string) => {
    setSelectedLocations((prev) => prev.filter((l) => l !== id));
  }, []);

  // Reporting chain handler
  const handleViewReportingChain = useCallback(
    (person: EmployeeDirectoryDTO) => {
      setSelectedPerson(person);
      setIsChainDialogOpen(true);
    },
    [],
  );

  // CRUD handlers
  const handleCreate = useCallback(() => {
    setEditingPerson(null);
    setIsFormOpen(true);
  }, []);

  const handleEdit = useCallback((person: EmployeeDirectoryDTO) => {
    setEditingPerson(person);
    setIsFormOpen(true);
  }, []);

  const handleDeleteClick = useCallback((person: EmployeeDirectoryDTO) => {
    setDeletingPerson(person);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingPerson) return;

    setIsDeleting(true);
    try {
      const result = await deletePersonAction(deletingPerson.id);
      if (result.success) {
        toast.success("Person deleted successfully");
        setDeletingPerson(null);
        reloadData();
      } else {
        toast.error(result.error);
      }
    } catch (_error) {
      toast.error("Failed to delete person");
    } finally {
      setIsDeleting(false);
    }
  }, [deletingPerson, reloadData]);

  const handleFormSuccess = useCallback(() => {
    reloadData();
  }, [reloadData]);

  // Toggle person exclusion (exclude/include from TechHub)
  const handleToggleExclusion = useCallback(
    async (person: EmployeeDirectoryDTO) => {
      setIsTogglingExclusion(true);
      try {
        const newExcluded = !person.isExcluded;
        const result = await togglePersonExclusionAction(
          person.id,
          newExcluded,
        );
        if (result.success) {
          toast.success(
            newExcluded
              ? `${person.fullName} has been excluded from TechHub`
              : `${person.fullName} has been included in TechHub`,
          );
          reloadData();
          loadExcludedCount();
        } else {
          toast.error(result.error);
        }
      } catch (_error) {
        toast.error("Failed to update person exclusion status");
      } finally {
        setIsTogglingExclusion(false);
      }
    },
    [reloadData, loadExcludedCount],
  );

  // Handle status filter change
  const handleStatusFilterChange = useCallback((status: StatusFilter) => {
    setStatusFilter(status);
    // Reset search and filters when switching status
    setSearchQuery("");
    setSelectedDepartments([]);
    setSelectedLocations([]);
  }, []);

  // Handle sync from Microsoft Graph
  const handleSync = useCallback(async () => {
    setIsSyncing(true);
    let queued = false;
    try {
      // Fetch defaults for sync (BARQ org unit, viewer role)
      const defaults = await getPersonSyncDefaultsAction();
      if (!defaults.success) {
        toast.error(defaults.error || "Failed to get sync defaults");
        return;
      }

      const result = await enqueueUsersFromGraphSyncAction({
        includeDisabled: false,
        includeGuests: false,
        defaultOrgUnitId: defaults.data.orgUnitId,
        defaultPrimaryRoleId: defaults.data.roleId,
        deactivateMissing: true,
      });

      if (result.success) {
        queued = true;
        setSyncJobId(result.data.jobId);
        setSyncLabel("Queued");
        toast.info(
          "Microsoft Graph sync queued. It will start after earlier sync jobs; the start time is not yet known.",
          {
            description: `Job ${result.data.jobId}. It continues if you leave this page.`,
          },
        );
      } else {
        toast.error(result.error || "Sync failed");
      }
    } catch {
      toast.error("Sync failed");
    } finally {
      if (!queued) setIsSyncing(false);
    }
  }, []);

  // Auto-scroll to chart when switching to orgchart view
  useEffect(() => {
    if (activeView === "orgchart" && chartContainerRef.current) {
      // Small delay to allow content to render
      setTimeout(() => {
        chartContainerRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 100);
    }
  }, [activeView]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold">Persons</h2>
          <div className="text-muted-foreground">
            {isLoading ? (
              <Skeleton className="h-4 w-32" />
            ) : (
              <>
                {total} {total !== 1 ? "people" : "person"}
                {statusFilter === "excluded" && (
                  <span className="ml-1 text-sm text-amber-600">
                    (excluded)
                  </span>
                )}
                {(searchQuery ||
                  selectedDepartments.length > 0 ||
                  selectedLocations.length > 0) && (
                  <span className="ml-1 text-sm">(filtered)</span>
                )}
                {total > persons.length && (
                  <span className="ml-1 text-sm">
                    (showing first {persons.length})
                  </span>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canSync && statusFilter === "active" && (
            <Button onClick={handleSync} disabled={isSyncing} variant="outline">
              <RefreshCw
                className={`mr-2 h-4 w-4 ${isSyncing ? "animate-spin" : ""}`}
              />
              {isSyncing ? `${syncLabel}...` : "Sync Now"}
            </Button>
          )}
          {canCreate && statusFilter === "active" && (
            <Button onClick={handleCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              New Person
            </Button>
          )}
        </div>
      </div>

      {/* Status Filter Tabs (Active/Excluded) */}
      {canManagePersons && (
        <div className="flex items-center gap-2">
          <Button
            variant={statusFilter === "active" ? "default" : "outline"}
            size="sm"
            onClick={() => handleStatusFilterChange("active")}
            className="gap-2"
          >
            <Users className="h-4 w-4" />
            Active
          </Button>
          <Button
            variant={statusFilter === "excluded" ? "default" : "outline"}
            size="sm"
            onClick={() => handleStatusFilterChange("excluded")}
            className="gap-2"
          >
            <UserX className="h-4 w-4" />
            Excluded
            {excludedCount > 0 && (
              <Badge variant="secondary" className="ml-1">
                {excludedCount}
              </Badge>
            )}
          </Button>
        </div>
      )}

      {/* Search and Filters */}
      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row">
          <DirectorySearch
            value={searchQuery}
            onChange={setSearchQuery}
            className="flex-1"
          />
          {optionsLoaded && (
            <DirectoryFilters
              departments={departments}
              locations={locations}
              selectedDepartments={selectedDepartments}
              selectedLocations={selectedLocations}
              onDepartmentsChange={setSelectedDepartments}
              onLocationsChange={setSelectedLocations}
            />
          )}
        </div>

        {/* Active filter pills */}
        <ActiveFilterPills
          departments={departments}
          locations={locations}
          selectedDepartments={selectedDepartments}
          selectedLocations={selectedLocations}
          onRemoveDepartment={handleRemoveDepartment}
          onRemoveLocation={handleRemoveLocation}
        />
      </div>

      {/* Tabs */}
      <Tabs
        value={activeView}
        onValueChange={(v) => setActiveView(v as ViewType)}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="table" className="gap-2">
            <Table className="h-4 w-4" />
            Table
          </TabsTrigger>
          <TabsTrigger value="cards" className="gap-2">
            <LayoutGrid className="h-4 w-4" />
            Cards
          </TabsTrigger>
          <TabsTrigger value="orgchart" className="gap-2">
            <Network className="h-4 w-4" />
            Org Chart
          </TabsTrigger>
        </TabsList>

        <TabsContent value="table" className="space-y-4">
          <TableView
            persons={persons}
            isLoading={isLoading}
            onViewReportingChain={handleViewReportingChain}
            onEdit={canUpdate ? handleEdit : undefined}
            onDelete={canDelete ? handleDeleteClick : undefined}
            onToggleExclusion={
              canManagePersons ? handleToggleExclusion : undefined
            }
            isTogglingExclusion={isTogglingExclusion}
          />
        </TabsContent>

        <TabsContent value="cards" className="space-y-4">
          <CardGridView
            persons={persons}
            isLoading={isLoading}
            onViewReportingChain={handleViewReportingChain}
          />
        </TabsContent>

        <TabsContent
          value="orgchart"
          className="space-y-4"
          ref={chartContainerRef}
        >
          <OrgChartView
            employees={persons}
            isLoading={isLoading}
            onViewReportingChain={handleViewReportingChain}
          />
        </TabsContent>
      </Tabs>

      {/* Reporting Chain Dialog */}
      <ReportingChainDialog
        employee={selectedPerson}
        open={isChainDialogOpen}
        onOpenChange={setIsChainDialogOpen}
      />

      {/* Person Form Dialog */}
      <PersonForm
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingPerson(null);
        }}
        onSuccess={handleFormSuccess}
        person={
          editingPerson
            ? {
                id: editingPerson.id,
                firstName: editingPerson.firstName,
                lastName: editingPerson.lastName,
                middleName: null,
                email: editingPerson.email,
                phone: editingPerson.phone,
                employeeId: editingPerson.employeeId,
                organizationUnitId: editingPerson.orgUnitId,
                locationId: editingPerson.locationId,
                managerId: editingPerson.managerId,
                title: editingPerson.title,
                department: null,
                hireDate: null,
                terminationDate: null,
                isActive: editingPerson.isActive,
                isExcluded: editingPerson.isExcluded,
                orgUnitName: editingPerson.orgUnitName ?? null,
                metadata: null,
                createdAt: "",
                updatedAt: "",
              }
            : null
        }
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        open={!!deletingPerson}
        onOpenChange={(open) => !open && setDeletingPerson(null)}
        onConfirm={handleDeleteConfirm}
        isDeleting={isDeleting}
        personName={deletingPerson?.fullName ?? ""}
      />
    </div>
  );
}
