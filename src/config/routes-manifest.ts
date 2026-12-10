/**
 * Routes Manifest - Single Source of Truth
 *
 * This file is the ONLY place where routes should be defined.
 * All other route configurations are code-generated from this manifest.
 *
 * Generated artifacts:
 * - navigation-groups/*.ts (navigation UI structure)
 * - protected-routes.ts (route-level permissions)
 *
 * DO NOT EDIT GENERATED FILES - Update this manifest instead and run the generator.
 */

import type { LucideIcon } from "lucide-react";
import {
  Home,
  Users,
  Package,
  Boxes,
  Settings,
  Shield,
  Clock,
  FolderTree,
  Building2,
  MapPin,
  Store,
  Briefcase,
  CheckSquare,
  LayoutDashboard,
  FileText,
  Database,
  Laptop,
  Layers,
  Network,
  FileCode,
  FileKey,
  ShoppingCart,
  AlertCircle,
  BellRing,
  BarChart3,
  BookOpen,
  Gauge,
  Activity,
  Archive,
  Wrench,
  ClipboardList,
  ShieldCheck,
  Workflow,
  Binary,
  HardDrive,
  UserPlus,
  Cloud,
  Inbox,
  Bell,
  CalendarDays,
  Mail,
  FilePlus2,
} from "lucide-react";
import type { PermissionKey } from "@/core/domain/value-objects/permission-key";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import type { FeatureFlagKey } from "@/lib/features/feature-flag-keys";

/**
 * Icon name mapping for code generation
 * Maps icon component to its import name
 */
export const ICON_NAME_MAP = new Map<LucideIcon, string>([
  [Home, "Home"],
  [Users, "Users"],
  [Package, "Package"],
  [Boxes, "Boxes"],
  [Settings, "Settings"],
  [Shield, "Shield"],
  [Clock, "Clock"],
  [FolderTree, "FolderTree"],
  [Building2, "Building2"],
  [MapPin, "MapPin"],
  [Store, "Store"],
  [Briefcase, "Briefcase"],
  [CheckSquare, "CheckSquare"],
  [LayoutDashboard, "LayoutDashboard"],
  [FileText, "FileText"],
  [Database, "Database"],
  [Laptop, "Laptop"],
  [Layers, "Layers"],
  [Network, "Network"],
  [FileCode, "FileCode"],
  [FileKey, "FileKey"],
  [ShoppingCart, "ShoppingCart"],
  [AlertCircle, "AlertCircle"],
  [BarChart3, "BarChart3"],
  [BookOpen, "BookOpen"],
  [Gauge, "Gauge"],
  [Activity, "Activity"],
  [Archive, "Archive"],
  [Wrench, "Wrench"],
  [ClipboardList, "ClipboardList"],
  [Workflow, "Workflow"],
  [ShieldCheck, "ShieldCheck"],
  [Binary, "Binary"],
  [HardDrive, "HardDrive"],
  [UserPlus, "UserPlus"],
  [Cloud, "Cloud"],
  [Inbox, "Inbox"],
  [Bell, "Bell"],
  [BellRing, "BellRing"],
  [CalendarDays, "CalendarDays"],
  [Mail, "Mail"],
  [FilePlus2, "FilePlus2"],
]);

/**
 * Route definition in the manifest
 */
export interface RouteDefinition {
  /** Route path (Next.js pattern with [id] for dynamic segments) */
  path: string;

  /** Display label for navigation */
  label: string;

  /** Lucide icon component */
  icon: LucideIcon;

  /** Icon name (for code generation) */
  iconName?: string;

  /** Short description for tooltips/documentation */
  description?: string;

  /** Required permission constant names (ANY - OR logic) - e.g., ["DASHBOARD_VIEW"] */
  requiredPermissions?: string[];

  /** Resolved permission keys for runtime checks */
  _permissionKeys?: PermissionKey[];

  /** Required permission constant names (ALL - AND logic) - e.g., ["USERS_VIEW", "USERS_MANAGE"] */
  requiredAllPermissions?: string[];

  /** Required role names (ANY - OR logic) */
  requiredRoles?: string[];

  /** Feature flag required to access this route */
  featureFlag?: FeatureFlagKey;

  /** Navigation visibility */
  visibleInNav?: boolean;

  /** Badge text (e.g., "New", "Beta") or "dynamic" for real-time counts */
  badge?: string | "dynamic";

  /** Navigation group this route belongs to */
  navGroup?: NavGroupId;

  /** Parent route path (for hierarchical nav) */
  parentRoute?: string;

  /** Whether this route should be visible by default in nav */
  defaultVisible?: boolean;

  /** Whether this is a child route that shouldn't appear in primary nav */
  isChildRoute?: boolean;

  /** Sort order within navigation group (lower = higher) */
  navOrder?: number;

  /**
   * Sub-routes that must NOT mark this nav item active, though they start with
   * its path (e.g. "/workflows/requests/new" under "/workflows/requests").
   */
  activeExcludes?: readonly string[];
}

/**
 * Navigation group identifiers
 */
export type NavGroupId =
  | "main"
  | "foundation"
  | "assets"
  | "asset-catalog"
  | "services-cmdb"
  | "workflows"
  | "compliance"
  | "system"
  | "rbac";

/**
 * Navigation group metadata
 */
export interface NavGroupMetadata {
  id: NavGroupId;
  title: string;
  collapsible: boolean;
  defaultCollapsed?: boolean;
  permission?: PermissionKey;
  order: number;
}

/**
 * Navigation groups configuration
 */
export const NAV_GROUPS: Record<NavGroupId, NavGroupMetadata> = {
  main: {
    id: "main",
    title: "Main",
    collapsible: false,
    order: 1,
  },
  foundation: {
    id: "foundation",
    title: "Foundation",
    collapsible: true,
    defaultCollapsed: false,
    order: 2,
  },
  assets: {
    id: "assets",
    title: "Assets & Inventory",
    collapsible: true,
    defaultCollapsed: false,
    order: 3,
  },
  "asset-catalog": {
    id: "asset-catalog",
    title: "Asset Catalog",
    collapsible: true,
    defaultCollapsed: true,
    order: 4,
  },
  "services-cmdb": {
    id: "services-cmdb",
    title: "Services & CMDB",
    collapsible: true,
    defaultCollapsed: true,
    order: 5,
  },
  workflows: {
    id: "workflows",
    title: "Workflows",
    collapsible: true,
    defaultCollapsed: false,
    order: 5.5,
  },
  compliance: {
    id: "compliance",
    title: "Compliance & Governance",
    collapsible: true,
    defaultCollapsed: true,
    order: 6,
  },
  system: {
    id: "system",
    title: "System & Operations",
    collapsible: true,
    defaultCollapsed: true,
    order: 7,
  },
  rbac: {
    id: "rbac",
    title: "RBAC & Access Control",
    collapsible: true,
    defaultCollapsed: true,
    permission: PERMISSIONS.USERS_VIEW,
    order: 8,
  },
};

/**
 * Routes Manifest - Single source of truth for all routes
 *
 * Guidelines:
 * - Keep routes alphabetically sorted within each section
 * - Always specify requiredPermissions (even if empty)
 * - Use visibleInNav: false for child routes
 * - Add featureFlag for module-gated features
 */
export const ROUTES_MANIFEST: RouteDefinition[] = [
  // ============================================================================
  // MAIN GROUP
  // ============================================================================
  {
    path: "/dashboard",
    label: "Dashboard",
    icon: Home,
    description: "Overview and statistics",
    requiredPermissions: ["DASHBOARD_VIEW"],
    visibleInNav: true,
    navGroup: "main",
    navOrder: 1,
  },
  {
    path: "/intune/devices",
    label: "Intune Devices",
    icon: Laptop,
    description: "View and manage Microsoft Intune devices",
    requiredPermissions: ["INTUNE_DEVICES_VIEW"],
    featureFlag: "INTUNE",
    visibleInNav: true,
    navGroup: "main",
    navOrder: 2,
  },
  {
    path: "/intune/devices/[id]",
    label: "Intune Device Details",
    icon: Laptop,
    description: "View specific Intune device details",
    requiredPermissions: ["INTUNE_DEVICES_VIEW"],
    featureFlag: "INTUNE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/intune/devices",
  },
  {
    path: "/oci-sync",
    label: "OCI Cloud Sync",
    icon: Cloud,
    description: "OCI Cloud Infrastructure resource sync",
    requiredPermissions: ["OCI_SYNC_VIEW"],
    featureFlag: "OCI_SYNC",
    visibleInNav: true,
    navGroup: "main",
    navOrder: 3,
  },
  {
    path: "/data-import",
    label: "Data Import",
    icon: Database,
    description:
      "Import people, assets, CMDB, licenses, and more from Excel or CSV",
    requiredPermissions: ["DATA_IMPORT_MANAGE", "ASSETS_CREATE"],
    featureFlag: "DATA_IMPORT",
    visibleInNav: true,
    navGroup: "main",
    navOrder: 4,
  },
  {
    path: "/analytics",
    label: "Analytics",
    icon: LayoutDashboard,
    description: "Asset statistics and charts",
    requiredPermissions: ["ASSETS_VIEW"],
    visibleInNav: false, // Hidden until implemented
    navGroup: "main",
    navOrder: 5,
  },
  {
    path: "/reports",
    label: "Reports",
    icon: FileText,
    description: "Reports & analytics with PDF export and scheduled delivery",
    requiredPermissions: ["REPORTS_VIEW"],
    featureFlag: "REPORTS",
    visibleInNav: true,
    navGroup: "main",
    navOrder: 6,
  },
  {
    path: "/reports/[reportId]",
    label: "Report Viewer",
    icon: FileText,
    description: "Individual report viewer with filters and export",
    requiredPermissions: ["REPORTS_VIEW"],
    featureFlag: "REPORTS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/reports",
  },
  {
    path: "/reports/schedules",
    label: "Report Schedules",
    icon: FileText,
    description: "Manage scheduled report email deliveries",
    requiredPermissions: ["REPORTS_SCHEDULE", "REPORTS_MANAGE"],
    featureFlag: "REPORTS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/reports",
  },
  {
    path: "/docs",
    label: "Documentation",
    icon: BookOpen,
    description: "In-app documentation and help guides",
    requiredPermissions: ["DASHBOARD_VIEW"],
    visibleInNav: false, // Hidden until completed
    navGroup: "main",
    navOrder: 6,
  },
  {
    path: "/docs/[...slug]",
    label: "Documentation Page",
    icon: BookOpen,
    description: "View specific documentation page",
    requiredPermissions: ["DASHBOARD_VIEW"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/docs",
  },
  {
    path: "/profile",
    label: "Profile",
    icon: Users,
    description: "User profile and account information",
    requiredPermissions: ["DASHBOARD_VIEW"],
    visibleInNav: false,
    navGroup: "main",
  },

  // TechHub header notifications (not a separate workflow sidebar item).
  {
    path: "/notifications",
    label: "Notifications",
    icon: Bell,
    description: "Unified TechHub notifications center",
    requiredPermissions: ["WORKFLOWS_NOTIFICATIONS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    navGroup: "main",
  },

  // ============================================================================
  // FOUNDATION GROUP
  // ============================================================================
  {
    path: "/persons",
    label: "Persons",
    icon: Users,
    description: "Person directory - view all persons and employee directory",
    requiredPermissions: ["PERSONS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "foundation",
    navOrder: 1,
  },
  {
    path: "/persons/[id]",
    label: "Person Details",
    icon: Users,
    description:
      "Person details - 360-degree view with roles, reporting chain, and related entities",
    requiredPermissions: ["PERSONS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/persons",
  },
  {
    path: "/organization-units",
    label: "Organization", // "Organization" for short
    icon: FolderTree,
    description: "Organization unit management - view org hierarchy",
    requiredPermissions: ["ORGANIZATION_UNITS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "foundation",
    navOrder: 2,
  },
  {
    path: "/locations",
    label: "Locations",
    icon: MapPin,
    description: "Location management - view and manage physical locations",
    requiredPermissions: ["LOCATIONS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "foundation",
    navOrder: 3,
  },
  {
    path: "/vendors",
    label: "Vendors",
    icon: Store,
    description: "Vendor management - view and manage vendors",
    requiredPermissions: ["VENDORS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "foundation",
    navOrder: 4,
  },
  {
    path: "/vendors/[id]",
    label: "Vendor Details",
    icon: Store,
    description: "View specific vendor details and related entities",
    requiredPermissions: ["VENDORS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/vendors",
  },
  {
    path: "/vendor-contacts",
    label: "Vendor Contacts",
    icon: Users,
    description: "Manage vendor contact information",
    requiredPermissions: ["VENDORS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "foundation",
    navOrder: 5,
  },
  {
    path: "/fx-rates",
    label: "Exchange Rates",
    icon: Gauge,
    description: "Manage currency exchange rates for multi-currency support",
    requiredPermissions: ["FX_RATES_VIEW"],
    featureFlag: "FX_RATES",
    visibleInNav: true,
    navGroup: "foundation",
    navOrder: 6,
  },

  // ============================================================================
  // ASSETS & INVENTORY GROUP
  // ============================================================================
  {
    path: "/assets",
    label: "Assets",
    icon: Package,
    description: "Asset management - view all assets",
    requiredPermissions: ["ASSETS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 1,
  },
  {
    path: "/assets/[assetTag]",
    label: "Asset Details",
    icon: Package,
    description: "View specific asset details (360-degree view)",
    requiredPermissions: ["ASSETS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/assets",
  },
  {
    path: "/assets/[assetTag]/delivery-note",
    label: "Delivery Note",
    icon: Package,
    description: "Printable asset handover form for wet-signature",
    requiredPermissions: ["ASSETS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/assets",
  },
  {
    path: "/assets/import",
    label: "Bulk Import Assets",
    icon: Package,
    description: "Import assets from Excel or CSV",
    requiredPermissions: ["ASSETS_CREATE"],
    featureFlag: "ASSETS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/assets",
  },
  {
    path: "/asset-assignments",
    label: "Asset Assignments",
    icon: ClipboardList,
    description: "Asset assignment tracking",
    requiredPermissions: ["ASSET_ASSIGNMENTS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 2,
  },
  {
    path: "/asset-kits",
    label: "Asset Kits",
    icon: Boxes,
    description: "Pre-configured asset kits for bulk deployment",
    requiredPermissions: ["ASSET_KITS_VIEW"],
    featureFlag: "ASSET_KITS",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 3,
  },
  {
    path: "/asset-reservations",
    label: "Asset Reservations",
    icon: Clock,
    description: "Asset reservation management",
    requiredPermissions: ["ASSET_RESERVATIONS_VIEW"],
    featureFlag: "ASSET_RESERVATIONS",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 4,
  },
  {
    path: "/asset-disposals",
    label: "Asset Disposals",
    icon: Archive,
    description: "Asset disposal tracking and approval workflow",
    requiredPermissions: ["ASSET_DISPOSALS_VIEW"],
    featureFlag: "ASSET_DISPOSALS",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 5,
  },
  {
    path: "/stock-locations",
    label: "Stock Locations",
    icon: Building2,
    description: "Warehouse and stock location management",
    requiredPermissions: ["STOCK_LOCATIONS_VIEW"],
    featureFlag: "INVENTORY",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 6,
  },
  {
    path: "/stock-movements",
    label: "Stock Movements",
    icon: Activity,
    description: "Track asset movements between locations",
    requiredPermissions: ["STOCK_MOVEMENTS_VIEW"],
    featureFlag: "INVENTORY",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 7,
  },
  {
    path: "/maintenance/schedules",
    label: "Maintenance Schedules",
    icon: Wrench,
    description: "Scheduled maintenance planning",
    requiredPermissions: ["MAINTENANCE_SCHEDULES_VIEW"],
    featureFlag: "MAINTENANCE",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 8,
  },
  {
    path: "/maintenance/records",
    label: "Maintenance Records",
    icon: ClipboardList,
    description: "Historical maintenance tracking",
    requiredPermissions: ["MAINTENANCE_RECORDS_VIEW"],
    featureFlag: "MAINTENANCE",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 9,
  },
  {
    path: "/warranties",
    label: "Warranties",
    icon: ShieldCheck,
    description: "Warranty tracking and management",
    requiredPermissions: ["WARRANTIES_VIEW"],
    featureFlag: "WARRANTIES",
    visibleInNav: true,
    navGroup: "assets",
    navOrder: 10,
  },

  // ============================================================================
  // ASSET CATALOG GROUP
  // ============================================================================
  {
    path: "/asset-categories",
    label: "Asset Categories",
    icon: FolderTree,
    description: "Asset category management - view all categories",
    requiredPermissions: ["ASSET_CATEGORIES_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: true,
    navGroup: "asset-catalog",
    navOrder: 1,
  },
  {
    path: "/asset-categories/[id]",
    label: "Asset Category Details",
    icon: FolderTree,
    description: "View specific asset category with custom fields",
    requiredPermissions: ["ASSET_CATEGORIES_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/asset-categories",
  },
  {
    path: "/asset-categories/[id]/assets",
    label: "Asset Category Assets",
    icon: Package,
    description: "View assets that belong to a specific category",
    requiredPermissions: ["ASSET_CATEGORIES_VIEW", "ASSETS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/asset-categories",
  },
  {
    path: "/asset-models",
    label: "Asset Models",
    icon: Layers,
    description: "Asset model management - view all asset models",
    requiredPermissions: ["ASSET_MODELS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: true,
    navGroup: "asset-catalog",
    navOrder: 2,
  },
  {
    path: "/asset-models/[id]",
    label: "Asset Model Details",
    icon: Layers,
    description: "View specific asset model details with assets and statistics",
    requiredPermissions: ["ASSET_MODELS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/asset-models",
  },
  {
    path: "/field-definitions",
    label: "Custom Fields",
    icon: FileCode,
    description: "Custom field definitions for dynamic attributes",
    requiredPermissions: ["FIELD_DEFINITIONS_VIEW"],
    featureFlag: "ASSETS",
    visibleInNav: true,
    navGroup: "asset-catalog",
    navOrder: 3,
  },
  {
    path: "/lifecycle-states",
    label: "Lifecycle States",
    icon: Workflow,
    description: "Asset lifecycle state management",
    requiredPermissions: ["LIFECYCLE_STATES_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "asset-catalog",
    navOrder: 4,
  },
  {
    path: "/lifecycle-models",
    label: "Lifecycle Models",
    icon: Layers,
    description: "Define lifecycle models and phases",
    requiredPermissions: ["LIFECYCLE_MODELS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "asset-catalog",
    navOrder: 5,
  },
  {
    path: "/lifecycle-transitions",
    label: "Lifecycle Transitions",
    icon: Workflow,
    description: "Configure allowed transitions between lifecycle states",
    requiredPermissions: ["LIFECYCLE_TRANSITIONS_VIEW"],
    featureFlag: "FOUNDATION",
    visibleInNav: true,
    navGroup: "asset-catalog",
    navOrder: 6,
  },

  // ============================================================================
  // SERVICES & CMDB GROUP
  // ============================================================================
  {
    path: "/services",
    label: "Services",
    icon: Gauge,
    description: "IT service catalog and management",
    requiredPermissions: ["SERVICES_VIEW"],
    featureFlag: "SERVICES",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 1,
  },
  {
    path: "/services/new",
    label: "Create Service",
    icon: Gauge,
    description: "Create new service",
    requiredPermissions: ["SERVICES_CREATE"],
    featureFlag: "SERVICES",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/services",
  },
  {
    path: "/services/[id]",
    label: "Service Details",
    icon: Gauge,
    description: "View specific service details and health metrics",
    requiredPermissions: ["SERVICES_VIEW"],
    featureFlag: "SERVICES",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/services",
  },
  {
    path: "/services/[id]/edit",
    label: "Edit Service",
    icon: Gauge,
    description: "Edit service information",
    requiredPermissions: ["SERVICES_MANAGE"],
    featureFlag: "SERVICES",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/services",
  },
  {
    path: "/business-processes",
    label: "Business Processes",
    icon: Workflow,
    description: "Business process management",
    requiredPermissions: ["BUSINESS_PROCESSES_VIEW"],
    featureFlag: "SERVICES",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 2,
  },
  {
    path: "/business-processes/[id]",
    label: "Business Process Details",
    icon: Workflow,
    description: "View specific business process details",
    requiredPermissions: ["BUSINESS_PROCESSES_VIEW"],
    featureFlag: "SERVICES",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/business-processes",
  },
  {
    path: "/business-processes/[id]/edit",
    label: "Edit Business Process",
    icon: Workflow,
    description: "Edit business process information",
    requiredPermissions: ["BUSINESS_PROCESSES_MANAGE"],
    featureFlag: "SERVICES",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/business-processes",
  },
  {
    path: "/configuration-items",
    label: "Configuration Items",
    icon: HardDrive,
    description: "CMDB configuration item management",
    requiredPermissions: ["CONFIGURATION_ITEMS_VIEW"],
    featureFlag: "CMDB",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 3,
  },
  {
    path: "/configuration-items/topology",
    label: "CI Topology Map",
    icon: Network,
    description: "Interactive topology of CI relationships and dependencies",
    requiredPermissions: ["CONFIGURATION_ITEMS_VIEW"],
    featureFlag: "CMDB",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 4,
  },
  {
    path: "/ci-classes",
    label: "CI Classes",
    icon: Binary,
    description: "Configuration item class definitions",
    requiredPermissions: ["CI_CLASSES_VIEW"],
    featureFlag: "CMDB",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 5,
  },
  {
    path: "/ci-relationships",
    label: "CI Relationships",
    icon: Network,
    description: "Configuration item relationship mapping",
    requiredPermissions: ["CI_RELATIONSHIPS_VIEW"],
    featureFlag: "CMDB",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 6,
  },
  {
    path: "/relationship-types",
    label: "Relationship Types",
    icon: Network,
    description: "Define and manage CI relationship types",
    requiredPermissions: ["RELATIONSHIP_TYPES_VIEW"],
    featureFlag: "CMDB",
    visibleInNav: true,
    navGroup: "services-cmdb",
    navOrder: 7,
  },

  // ============================================================================
  // COMPLIANCE & GOVERNANCE GROUP
  // ============================================================================
  {
    path: "/contracts",
    label: "Contracts",
    icon: FileText,
    description: "Contract management",
    requiredPermissions: ["CONTRACTS_VIEW"],
    featureFlag: "CONTRACTS",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 1,
  },
  {
    path: "/contract-types",
    label: "Contract Types",
    icon: FileCode,
    description: "Contract type management",
    requiredPermissions: ["CONTRACT_TYPES_VIEW"],
    featureFlag: "CONTRACTS",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 2,
  },
  {
    path: "/license-products",
    label: "License Products",
    icon: FileKey,
    description: "License product management",
    requiredPermissions: ["LICENSE_PRODUCTS_VIEW"],
    featureFlag: "LICENSES",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 3,
  },
  {
    path: "/license-entitlements",
    label: "License Entitlements",
    icon: ShoppingCart,
    description: "License entitlement management",
    requiredPermissions: ["LICENSE_ENTITLEMENTS_VIEW"],
    featureFlag: "LICENSES",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 4,
  },
  {
    path: "/license-allocations",
    label: "License Allocations",
    icon: ClipboardList,
    description: "License allocation tracking",
    requiredPermissions: ["LICENSE_ALLOCATIONS_VIEW"],
    featureFlag: "LICENSES",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 5,
  },
  {
    path: "/data-domains",
    label: "Data Domains",
    icon: FolderTree,
    description: "Data domain management for governance",
    requiredPermissions: ["DATA_DOMAINS_VIEW"],
    featureFlag: "GOVERNANCE",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 6,
  },
  {
    path: "/data-ownerships",
    label: "Data Ownerships",
    icon: Users,
    description: "Data ownership assignment management",
    requiredPermissions: ["DATA_OWNERSHIPS_VIEW"],
    featureFlag: "GOVERNANCE",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 7,
  },
  {
    path: "/attachment-types",
    label: "Attachment Types",
    icon: FileCode,
    description: "Attachment type management",
    requiredPermissions: ["ATTACHMENT_TYPES_VIEW"],
    featureFlag: "ATTACHMENTS",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 8,
  },
  {
    path: "/attachments",
    label: "Attachments",
    icon: FileText,
    description: "Attachment management across all entities",
    requiredPermissions: ["ATTACHMENTS_VIEW"],
    featureFlag: "ATTACHMENTS",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 9,
  },
  {
    path: "/verification-campaigns",
    label: "Verification Campaigns",
    icon: CheckSquare,
    description: "Data verification and validation campaigns",
    requiredPermissions: ["VERIFICATION_CAMPAIGNS_VIEW"],
    featureFlag: "GOVERNANCE",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 10,
  },

  {
    path: "/knowledge-base",
    label: "Knowledge Base",
    icon: BookOpen,
    description: "Internal policies, procedures and curated knowledge",
    requiredPermissions: ["KNOWLEDGE_BASE_VIEW"],
    featureFlag: "KNOWLEDGE_BASE",
    visibleInNav: true,
    navGroup: "compliance",
    navOrder: 11,
  },
  {
    path: "/knowledge-base/new",
    label: "New Knowledge Article",
    icon: BookOpen,
    requiredPermissions: ["KNOWLEDGE_BASE_CREATE"],
    featureFlag: "KNOWLEDGE_BASE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/knowledge-base",
  },
  {
    path: "/knowledge-base/[id]",
    label: "Knowledge Article",
    icon: BookOpen,
    requiredPermissions: ["KNOWLEDGE_BASE_VIEW"],
    featureFlag: "KNOWLEDGE_BASE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/knowledge-base",
  },
  {
    path: "/knowledge-base/[id]/edit",
    label: "Edit Knowledge Article",
    icon: BookOpen,
    requiredPermissions: ["KNOWLEDGE_BASE_UPDATE"],
    featureFlag: "KNOWLEDGE_BASE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/knowledge-base",
  },

  // ============================================================================
  // SYSTEM & OPERATIONS GROUP
  // ============================================================================
  {
    path: "/admin",
    label: "Admin Dashboard",
    icon: Settings,
    description: "System administration dashboard",
    requiredPermissions: ["USERS_VIEW"],
    visibleInNav: false,
    navGroup: "system",
  },
  {
    path: "/admin/system-health",
    label: "System Health",
    icon: Activity,
    description: "System health monitoring and diagnostics",
    requiredPermissions: ["USERS_MANAGE"],
    visibleInNav: true,
    navGroup: "system",
    navOrder: 1,
  },
  {
    path: "/admin/features",
    label: "Feature Flags",
    icon: Settings,
    description: "Feature flag management",
    requiredPermissions: ["FEATURE_FLAGS_MANAGE"],
    visibleInNav: true,
    navGroup: "system",
    navOrder: 2,
  },
  {
    path: "/admin/backups",
    label: "Database Backups",
    icon: HardDrive,
    description: "Create, download, and manage database backups",
    requiredPermissions: ["DATABASE_BACKUP"],
    visibleInNav: true,
    navGroup: "system",
    navOrder: 3,
  },
  {
    path: "/admin/settings",
    label: "System Settings",
    icon: Wrench,
    description: "Manage application configuration and environment settings",
    requiredPermissions: ["SETTINGS_MANAGE"],
    visibleInNav: true,
    navGroup: "system",
    navOrder: 4,
  },
  {
    path: "/admin/cmdb-health",
    label: "CMDB Health",
    icon: Activity,
    description: "CMDB data quality health metrics dashboard",
    requiredPermissions: ["CONFIGURATION_ITEMS_VIEW"],
    featureFlag: "CMDB",
    visibleInNav: true,
    navGroup: "system",
    navOrder: 5,
  },
  {
    path: "/admin/assignment-conflicts",
    label: "Assignment Conflicts",
    icon: AlertCircle,
    description:
      "Review and resolve conflicts between Intune and manual asset assignments",
    requiredPermissions: ["ASSET_ASSIGNMENTS_VIEW"],
    featureFlag: "INTUNE",
    visibleInNav: true,
    navGroup: "system",
    navOrder: 6,
  },

  // ============================================================================
  // RBAC & ACCESS CONTROL GROUP
  // ============================================================================
  {
    path: "/admin/roles",
    label: "System Roles",
    icon: Shield,
    description: "Role management - view, create, edit, delete roles",
    requiredPermissions: ["ROLES_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 1,
  },
  {
    path: "/admin/roles/new",
    label: "Create Role",
    icon: Shield,
    description: "Create new role",
    requiredPermissions: ["ROLES_CREATE"],
    featureFlag: "RBAC",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/admin/roles",
  },
  {
    path: "/admin/roles/[name]",
    label: "Role Details",
    icon: Shield,
    description: "View/edit specific role",
    requiredPermissions: ["ROLES_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/admin/roles",
  },
  {
    path: "/admin/roles/[name]/permissions",
    label: "Role Permissions",
    icon: Shield,
    description: "Assign permissions to role",
    requiredPermissions: ["ROLES_MANAGE"],
    featureFlag: "RBAC",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/admin/roles",
  },
  {
    path: "/admin/permissions",
    label: "Permissions",
    icon: ShieldCheck,
    description:
      "Permission management - view, create, edit, delete permissions",
    requiredPermissions: ["PERMISSIONS_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 2,
  },
  {
    path: "/admin/permissions/new",
    label: "Create Permission",
    icon: ShieldCheck,
    description: "Create new permission",
    requiredPermissions: ["PERMISSIONS_CREATE"],
    featureFlag: "RBAC",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/admin/permissions",
  },
  {
    path: "/admin/permissions/[name]",
    label: "Permission Details",
    icon: ShieldCheck,
    description: "View/edit specific permission",
    requiredPermissions: ["PERMISSIONS_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/admin/permissions",
  },
  {
    path: "/admin/users",
    label: "Users",
    icon: Users,
    description: "User management - view users and their roles",
    requiredPermissions: ["USERS_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 3,
  },
  {
    path: "/admin/user-provisioning",
    label: "User Provisioning",
    icon: UserPlus,
    description: "Link persons to users and create missing accounts",
    requiredPermissions: ["USERS_MANAGE"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 4,
  },
  {
    path: "/admin/users/[email]/roles",
    label: "User Roles",
    icon: Users,
    description: "Assign roles to user",
    requiredPermissions: ["USERS_MANAGE"],
    featureFlag: "RBAC",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/admin/users",
  },
  {
    path: "/admin/audit-logs",
    label: "Audit Logs",
    icon: AlertCircle,
    description: "View audit logs of all RBAC changes",
    requiredPermissions: ["AUDIT_LOGS_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 5,
  },
  {
    path: "/admin/alerts",
    label: "System Alerts",
    icon: BellRing,
    description: "Review system warnings and errors and acknowledge them",
    requiredPermissions: ["SYSTEM_ALERTS_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 6,
  },
  {
    path: "/rbac-analytics",
    label: "RBAC Analytics",
    icon: BarChart3,
    description: "RBAC analytics dashboard",
    requiredPermissions: ["ROLES_VIEW"],
    featureFlag: "RBAC",
    visibleInNav: true,
    navGroup: "rbac",
    navOrder: 7,
  },
  {
    path: "/settings",
    label: "Settings",
    icon: Settings,
    description: "Application settings",
    requiredPermissions: ["SETTINGS_VIEW"],
    visibleInNav: false,
    navGroup: "main",
  },
  {
    path: "/admin/workers",
    label: "Worker Status",
    icon: Activity,
    description: "Background job queue monitoring and worker status",
    requiredPermissions: ["SETTINGS_MANAGE"],
    visibleInNav: true,
    navGroup: "system",
    navOrder: 7,
  },

  // ============================================================================
  // REFERENCE ROUTES (Hidden from UI)
  // ============================================================================
  {
    path: "/tasks",
    label: "Tasks",
    icon: CheckSquare,
    description: "Manage your tasks",
    requiredPermissions: ["TASKS_VIEW"],
    visibleInNav: false, // Reference implementation only
    navGroup: "main",
  },
  {
    path: "/tasks/new",
    label: "Create Task",
    icon: CheckSquare,
    description: "Create new task",
    requiredPermissions: ["TASKS_CREATE"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/tasks",
  },
  {
    path: "/tasks/[id]",
    label: "Task Details",
    icon: CheckSquare,
    description: "View specific task (ownership checks apply for editing)",
    requiredPermissions: ["TASKS_VIEW"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/tasks",
  },
  {
    path: "/tasks/active",
    label: "Active Tasks",
    icon: CheckSquare,
    description: "View active tasks",
    requiredPermissions: ["TASKS_VIEW"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/tasks",
  },
  {
    path: "/tasks/completed",
    label: "Completed Tasks",
    icon: CheckSquare,
    description: "View completed tasks",
    requiredPermissions: ["TASKS_VIEW"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/tasks",
  },
  {
    path: "/tasks/archived",
    label: "Archived Tasks",
    icon: CheckSquare,
    description: "View archived tasks",
    requiredPermissions: ["TASKS_VIEW"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/tasks",
  },
  {
    path: "/team",
    label: "Team",
    icon: Users,
    description: "Team members list",
    requiredPermissions: ["USERS_VIEW"],
    visibleInNav: false,
    navGroup: "main",
  },
  {
    path: "/team/roles",
    label: "Team Roles",
    icon: Users,
    description: "Team role management",
    requiredPermissions: ["USERS_MANAGE"],
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/team",
  },

  // ============================================================================
  // WORKFLOWS GROUP — gated by WORKFLOW_ENGINE feature flag
  // ============================================================================

  {
    path: "/workflows/inbox",
    label: "Inbox",
    icon: Inbox,
    description:
      "Pending step actions, watched requests, and submitted requests",
    requiredPermissions: ["WORKFLOWS_INBOX_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: true,
    navGroup: "workflows",
    navOrder: 1,
    badge: "dynamic",
  },
  {
    // Signed-in confirmation page for email action links. No role gate: the
    // token's owner is enforced by the page and its server actions.
    path: "/workflows/email-action/[token]",
    label: "Email Action",
    icon: Mail,
    description: "Email action confirmation page (token ownership enforced)",
    requiredPermissions: [],
    visibleInNav: false,
  },
  {
    path: "/workflows/requests",
    label: "Requests",
    icon: ClipboardList,
    description: "Requests you submitted, are assigned to, or follow",
    requiredPermissions: ["WORKFLOWS_REQUESTS_VIEW_OWN"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: true,
    navGroup: "workflows",
    navOrder: 2,
    activeExcludes: ["/workflows/requests/new"],
  },
  {
    path: "/workflows/requests/[id]",
    label: "Request Detail",
    icon: ClipboardList,
    description: "Request detail, timeline, and action panel",
    requiredPermissions: ["WORKFLOWS_REQUESTS_VIEW_OWN"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/requests",
  },
  {
    path: "/workflows/requests/[id]/timeline",
    label: "Timeline",
    icon: Activity,
    description: "Append-only audit timeline for a request",
    requiredPermissions: ["WORKFLOWS_REQUESTS_VIEW_OWN"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/requests/[id]",
  },
  {
    path: "/workflows/requests/new/[formId]",
    label: "New Request",
    icon: ClipboardList,
    description: "Submit a new request against a form",
    requiredPermissions: ["WORKFLOWS_REQUESTS_SUBMIT"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/forms",
  },
  {
    path: "/workflows/forms",
    label: "New request",
    icon: FilePlus2,
    description: "Open a published request form directly",
    requiredPermissions: ["WORKFLOWS_REQUESTS_SUBMIT"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: true,
    navGroup: "workflows",
    navOrder: 3,
  },
  {
    path: "/request",
    label: "Request Portal",
    icon: FileText,
    description: "Legacy portal link redirects to dashboard forms",
    requiredPermissions: ["WORKFLOWS_REQUESTS_SUBMIT"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    navGroup: "workflows",
    parentRoute: "/workflows/forms",
  },
  {
    path: "/request/[formId]",
    label: "Submit Request",
    icon: FileText,
    description: "Legacy form link redirects to dashboard submission",
    requiredPermissions: ["WORKFLOWS_REQUESTS_SUBMIT"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    navGroup: "workflows",
    parentRoute: "/request",
  },
  {
    path: "/workflows/notifications",
    label: "Notifications",
    icon: Bell,
    description:
      "Legacy workflow notifications link (redirects to TechHub notifications)",
    requiredPermissions: ["WORKFLOWS_NOTIFICATIONS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    navGroup: "workflows",
    navOrder: 4,
    badge: "dynamic",
  },
  {
    path: "/workflows/analytics",
    label: "Analytics",
    icon: BarChart3,
    description: "Workflow throughput, SLA, and outcome dashboards",
    requiredPermissions: ["WORKFLOWS_ANALYTICS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: true,
    navGroup: "workflows",
    navOrder: 5,
  },
  {
    path: "/workflows/admin",
    label: "Workflow Admin",
    icon: Settings,
    description: "Forms, workflow definitions, calendars, and reference data",
    requiredPermissions: ["WORKFLOWS_FORMS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: true,
    navGroup: "workflows",
    navOrder: 6,
  },
  {
    path: "/workflows/admin/access-services",
    label: "Access Services",
    icon: ShieldCheck,
    description: "Manage the IT access service catalog for workflow forms",
    requiredPermissions: ["WORKFLOWS_ACCESS_SERVICES_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: true,
    navGroup: "workflows",
    navOrder: 7,
  },
  {
    path: "/workflows/admin/forms",
    label: "Forms",
    icon: FileText,
    requiredPermissions: ["WORKFLOWS_FORMS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/forms/new",
    label: "New Form",
    icon: FileText,
    requiredPermissions: ["WORKFLOWS_FORMS_CREATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/forms",
  },
  {
    path: "/workflows/admin/forms/[formId]",
    label: "Form Builder",
    icon: FileText,
    requiredPermissions: ["WORKFLOWS_FORMS_UPDATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/forms",
  },
  {
    path: "/workflows/admin/forms/[formId]/notifications",
    label: "Notifications",
    icon: Bell,
    requiredPermissions: ["WORKFLOWS_FORMS_MANAGE_NOTIFICATIONS"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/forms/[formId]",
  },
  {
    path: "/workflows/admin/forms/[formId]/people",
    label: "People",
    icon: Users,
    requiredPermissions: ["WORKFLOWS_FORMS_UPDATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/forms/[formId]",
  },
  {
    path: "/workflows/admin/users",
    label: "Workflow Users",
    icon: Users,
    requiredPermissions: ["WORKFLOWS_FORMS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/workflows",
    label: "Workflow Definitions",
    icon: Workflow,
    requiredPermissions: ["WORKFLOWS_DEFINITIONS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/workflows/new",
    label: "New Workflow",
    icon: Workflow,
    requiredPermissions: ["WORKFLOWS_DEFINITIONS_CREATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/workflows",
  },
  {
    path: "/workflows/admin/workflows/[workflowId]",
    label: "Workflow Builder",
    icon: Workflow,
    requiredPermissions: ["WORKFLOWS_DEFINITIONS_UPDATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/workflows",
  },
  {
    path: "/workflows/designer",
    label: "Workflow Designer",
    icon: Workflow,
    requiredPermissions: ["WORKFLOWS_DEFINITIONS_VIEW"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/designer/new",
    label: "New Workflow",
    icon: Workflow,
    requiredPermissions: ["WORKFLOWS_DEFINITIONS_CREATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/designer",
  },
  {
    path: "/workflows/designer/[workflowId]",
    label: "Workflow Builder",
    icon: Workflow,
    requiredPermissions: ["WORKFLOWS_DEFINITIONS_UPDATE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/designer",
  },
  {
    path: "/workflows/admin/calendars",
    label: "Calendars",
    icon: CalendarDays,
    requiredPermissions: ["WORKFLOWS_CALENDARS_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/hold-reasons",
    label: "Hold Reasons",
    icon: AlertCircle,
    requiredPermissions: ["WORKFLOWS_HOLD_REASONS_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/outcome-codes",
    label: "Outcome Codes",
    icon: CheckSquare,
    requiredPermissions: ["WORKFLOWS_OUTCOME_CODES_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/rejection-policies",
    label: "Rejection Policies",
    icon: Shield,
    requiredPermissions: ["WORKFLOWS_REJECTION_POLICIES_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/email-templates",
    label: "Email Templates",
    icon: FileText,
    requiredPermissions: ["WORKFLOWS_EMAIL_TEMPLATES_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/emails",
    label: "Workflow Emails",
    icon: Mail,
    requiredPermissions: ["WORKFLOWS_EMAIL_TEMPLATES_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/emails/log",
    label: "Sent Workflow Emails",
    icon: Mail,
    requiredPermissions: ["WORKFLOWS_EMAIL_TEMPLATES_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin/emails",
  },
  {
    path: "/workflows/admin/delegations",
    label: "Delegations",
    icon: UserPlus,
    requiredPermissions: ["WORKFLOWS_DELEGATIONS_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/blackout-periods",
    label: "Blackout Periods",
    icon: AlertCircle,
    requiredPermissions: ["WORKFLOWS_BLACKOUT_PERIODS_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/maintenance-windows",
    label: "Maintenance Windows",
    icon: Wrench,
    requiredPermissions: ["WORKFLOWS_MAINTENANCE_WINDOWS_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
  {
    path: "/workflows/admin/watcher-subscriptions",
    label: "Watcher Subscriptions",
    icon: Bell,
    requiredPermissions: ["WORKFLOWS_WATCHERS_MANAGE"],
    featureFlag: "WORKFLOW_ENGINE",
    visibleInNav: false,
    isChildRoute: true,
    parentRoute: "/workflows/admin",
  },
];

/**
 * Public routes that don't require authentication
 */
export const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/register",
  "/setup",
  "/unauthorized",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/auth/two-factor",
  "/auth/blocked",
  "/maintenance",
  "/feature-disabled",
  "/api/auth",
  "/api/health",
  "/health",
] as const;

/**
 * Get all routes for a specific navigation group
 */
export function getRoutesByNavGroup(groupId: NavGroupId): RouteDefinition[] {
  return ROUTES_MANIFEST.filter((route) => route.navGroup === groupId).sort(
    (a, b) => (a.navOrder || 999) - (b.navOrder || 999),
  );
}

/**
 * Get all routes that should be visible in navigation
 */
export function getVisibleNavRoutes(): RouteDefinition[] {
  return ROUTES_MANIFEST.filter((route) => route.visibleInNav === true);
}

/**
 * Get route definition by path
 */
export function getRouteByPath(path: string): RouteDefinition | undefined {
  return ROUTES_MANIFEST.find((route) => route.path === path);
}

/**
 * Get all child routes for a parent route
 */
export function getChildRoutes(parentPath: string): RouteDefinition[] {
  return ROUTES_MANIFEST.filter((route) => route.parentRoute === parentPath);
}

/**
 * Get all protected route paths
 */
export function getAllProtectedPaths(): string[] {
  return ROUTES_MANIFEST.map((route) => route.path);
}
