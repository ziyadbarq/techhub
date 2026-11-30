/**
 * Dashboard Page Client Component
 *
 * Role-aware: what each person sees is decided on the server (`access`).
 * Everyone with requests gets what is waiting for them and their own
 * requests first; asset numbers, the maintenance queue, recent changes and
 * the asset data-entry guide only appear for people who work with assets.
 */

"use client";

import {
  WelcomeBannerWidget,
  ProfileCardWidget,
  MyAssetsWidget,
  MyServicesWidget,
  MyPendingApprovalsWidget,
  MyMaintenanceTasksWidget,
  MetricsCardsWidget,
  RecentActivityWidget,
  TaskQueueWidget,
  DashboardSection,
  DependencyInfographic,
} from "@/components/dashboard";
import { QuickActionsWidget } from "@/components/dashboard/widgets/quick-actions-widget";
import { ExpiringWarrantiesWidget } from "@/components/warranties/expiring-warranties-widget";
import { CurrentPersonProvider } from "@/contexts/current-person-context";
import {
  MyRequestsWidget,
  StartRequestWidget,
  WaitingForYouWidget,
  WorkflowStatsWidget,
} from "@/components/dashboard/widgets/workflow-widgets";
import type {
  DashboardAccess,
  WorkflowSummary,
} from "@/components/dashboard/dashboard-types";

/**
 * Dashboard Widget Configuration
 * Toggle widgets on/off while features are being developed
 */
const DASHBOARD_CONFIG = {
  // Header
  welcomeBanner: true,

  // Overview row
  metricsCards: true,

  // Setup guide
  dependencyInfographic: true,

  // Left column - My Work section
  maintenanceTasks: false,
  pendingApprovals: false,

  // Left column - My Assignments section
  myAssets: false,
  myServices: false,

  // Overview grid
  taskQueue: true,
  recentActivity: true,

  // Right column
  profileCard: false,
  quickActions: false,
  expiringWarranties: false,
} as const;

export function DashboardPageClient({
  access,
  workflow,
}: {
  access: DashboardAccess;
  /** Null when the person has no requests module. */
  workflow: WorkflowSummary | null;
}) {
  const hasMyWorkWidgets =
    DASHBOARD_CONFIG.maintenanceTasks || DASHBOARD_CONFIG.pendingApprovals;
  const hasMyAssignmentsWidgets =
    DASHBOARD_CONFIG.myAssets || DASHBOARD_CONFIG.myServices;
  const hasLeftColumn = hasMyWorkWidgets || hasMyAssignmentsWidgets;
  const hasRightColumn =
    DASHBOARD_CONFIG.profileCard ||
    DASHBOARD_CONFIG.quickActions ||
    DASHBOARD_CONFIG.expiringWarranties;

  // The maintenance queue and recent changes are for asset people.
  const showTaskQueue = DASHBOARD_CONFIG.taskQueue && access.maintenance;
  const showRecentActivity =
    DASHBOARD_CONFIG.recentActivity && access.recentActivity;
  const hasOverviewGrid = showTaskQueue || showRecentActivity;

  return (
    <CurrentPersonProvider>
      <div className="space-y-6">
        {/* Welcome Banner */}
        {DASHBOARD_CONFIG.welcomeBanner && <WelcomeBannerWidget />}

        {/* Requests: what needs you, then your own */}
        {workflow ? (
          <>
            <WorkflowStatsWidget summary={workflow} />
            <div className="grid gap-6 lg:grid-cols-2">
              <WaitingForYouWidget
                summary={workflow}
                canSubmit={access.canSubmitRequests}
              />
              <MyRequestsWidget
                summary={workflow}
                canSubmit={access.canSubmitRequests}
              />
            </div>
            <StartRequestWidget summary={workflow} />
          </>
        ) : null}

        {/* Asset numbers: only the ones the person may see */}
        {DASHBOARD_CONFIG.metricsCards && (
          <MetricsCardsWidget
            show={{
              assets: access.assets,
              maintenance: access.maintenance,
              warranties: access.warranties,
            }}
          />
        )}

        {/* Maintenance queue + recent changes */}
        {hasOverviewGrid && (
          <div
            className={`grid gap-6 ${showTaskQueue && showRecentActivity ? "lg:grid-cols-2" : ""}`}
          >
            {showTaskQueue && <TaskQueueWidget />}
            {showRecentActivity && <RecentActivityWidget />}
          </div>
        )}

        {/* Data Entry Workflow Guide: for people who enter asset data */}
        {DASHBOARD_CONFIG.dependencyInfographic && access.assetSetupGuide && (
          <DependencyInfographic />
        )}

        {/* Main Dashboard Grid */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Column - 2/3 width */}
          {hasLeftColumn && (
            <div className="space-y-6 lg:col-span-2">
              {/* My Work Section */}
              {hasMyWorkWidgets && (
                <DashboardSection
                  title="My Work"
                  description="Tasks and approvals requiring your attention"
                  columns={2}
                >
                  {DASHBOARD_CONFIG.maintenanceTasks && (
                    <MyMaintenanceTasksWidget />
                  )}
                  {DASHBOARD_CONFIG.pendingApprovals && (
                    <MyPendingApprovalsWidget />
                  )}
                </DashboardSection>
              )}

              {/* My Assignments Section */}
              {hasMyAssignmentsWidgets && (
                <DashboardSection
                  title="My Assignments"
                  description="Assets and services assigned to you"
                  columns={2}
                >
                  {DASHBOARD_CONFIG.myAssets && <MyAssetsWidget />}
                  {DASHBOARD_CONFIG.myServices && <MyServicesWidget />}
                </DashboardSection>
              )}
            </div>
          )}

          {/* Right Column - 1/3 width (or full width if no left column) */}
          {hasRightColumn && (
            <div
              className={`space-y-6 ${!hasLeftColumn ? "lg:col-span-3 lg:mx-auto lg:max-w-md" : ""}`}
            >
              {DASHBOARD_CONFIG.profileCard && <ProfileCardWidget />}
              {DASHBOARD_CONFIG.quickActions && <QuickActionsWidget />}
              {DASHBOARD_CONFIG.expiringWarranties && (
                <ExpiringWarrantiesWidget daysThreshold={30} maxItems={5} />
              )}
            </div>
          )}
        </div>
      </div>
    </CurrentPersonProvider>
  );
}
