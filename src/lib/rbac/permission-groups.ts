/**
 * Permission Groups Configuration
 *
 * Organizes 276 permissions into 15 logical groups for better UX in permission assignment UI.
 * Each group contains related permissions based on functionality and domain.
 *
 * Groups:
 * 1. System & Administration (20 permissions)
 * 2. Foundation Layer (50 permissions)
 * 3. Asset Management (30 permissions)
 * 4. Maintenance Management (11 permissions)
 * 5. Inventory Management (9 permissions)
 * 6. Asset Operations (27 permissions)
 * 7. CMDB (27 permissions)
 * 8. Contract Management (15 permissions)
 * 9. License Management (22 permissions)
 * 10. Service Management (11 permissions)
 * 11. Governance & Compliance (23 permissions)
 * 12. Intune & MDM (6 permissions)
 * 13. Attachments & Documents (10 permissions)
 * 14. Exchange Rates (6 permissions)
 * 15. Knowledge Base (6 permissions)
 * 16. Development & Testing (6 permissions)
 */

import {
  PERMISSIONS,
  type PermissionKey,
} from "@/core/domain/value-objects/permission-key";

export interface PermissionGroup {
  id: string;
  label: string;
  description: string;
  icon?: string; // Lucide icon name (optional for future use)
  permissions: PermissionKey[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "system-admin",
    label: "System & Administration",
    description:
      "Core system administration, users, roles, permissions, and audit logs",
    icon: "Settings",
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.DASHBOARD_ANALYTICS,
      PERMISSIONS.SETTINGS_VIEW,
      PERMISSIONS.SETTINGS_MANAGE,
      PERMISSIONS.DATA_IMPORT_MANAGE,
      PERMISSIONS.USERS_VIEW,
      PERMISSIONS.USERS_CREATE,
      PERMISSIONS.USERS_UPDATE,
      PERMISSIONS.USERS_DELETE,
      PERMISSIONS.USERS_MANAGE,
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.ROLES_CREATE,
      PERMISSIONS.ROLES_UPDATE,
      PERMISSIONS.ROLES_DELETE,
      PERMISSIONS.ROLES_MANAGE,
      PERMISSIONS.PERMISSIONS_VIEW,
      PERMISSIONS.PERMISSIONS_CREATE,
      PERMISSIONS.PERMISSIONS_UPDATE,
      PERMISSIONS.PERMISSIONS_DELETE,
      PERMISSIONS.PERMISSIONS_MANAGE,
      PERMISSIONS.AUDIT_LOGS_VIEW,
      PERMISSIONS.AUDIT_LOGS_EXPORT,
      PERMISSIONS.SYSTEM_ALERTS_VIEW,
      PERMISSIONS.SYSTEM_ALERTS_MANAGE,
      PERMISSIONS.DATABASE_BACKUP,
      PERMISSIONS.DATABASE_RESTORE,
    ],
  },
  {
    id: "foundation",
    label: "Foundation Layer",
    description:
      "Organization units, persons, locations, vendors, and lifecycle management",
    icon: "Building2",
    permissions: [
      PERMISSIONS.ORGANIZATION_UNITS_VIEW,
      PERMISSIONS.ORGANIZATION_UNITS_CREATE,
      PERMISSIONS.ORGANIZATION_UNITS_UPDATE,
      PERMISSIONS.ORGANIZATION_UNITS_DELETE,
      PERMISSIONS.ORGANIZATION_UNITS_MANAGE,
      PERMISSIONS.PERSONS_VIEW,
      PERMISSIONS.PERSONS_CREATE,
      PERMISSIONS.PERSONS_UPDATE,
      PERMISSIONS.PERSONS_DELETE,
      PERMISSIONS.PERSONS_MANAGE,
      PERMISSIONS.PERSONS_SYNC,
      PERMISSIONS.LOCATIONS_VIEW,
      PERMISSIONS.LOCATIONS_CREATE,
      PERMISSIONS.LOCATIONS_UPDATE,
      PERMISSIONS.LOCATIONS_DELETE,
      PERMISSIONS.LOCATIONS_MANAGE,
      PERMISSIONS.VENDORS_VIEW,
      PERMISSIONS.VENDORS_CREATE,
      PERMISSIONS.VENDORS_UPDATE,
      PERMISSIONS.VENDORS_DELETE,
      PERMISSIONS.VENDORS_MANAGE,
      PERMISSIONS.VENDOR_CONTACTS_VIEW,
      PERMISSIONS.VENDOR_CONTACTS_CREATE,
      PERMISSIONS.VENDOR_CONTACTS_UPDATE,
      PERMISSIONS.VENDOR_CONTACTS_DELETE,
      PERMISSIONS.LIFECYCLE_MODELS_VIEW,
      PERMISSIONS.LIFECYCLE_MODELS_CREATE,
      PERMISSIONS.LIFECYCLE_MODELS_UPDATE,
      PERMISSIONS.LIFECYCLE_MODELS_DELETE,
      PERMISSIONS.LIFECYCLE_MODELS_MANAGE,
      PERMISSIONS.LIFECYCLE_STATES_VIEW,
      PERMISSIONS.LIFECYCLE_STATES_CREATE,
      PERMISSIONS.LIFECYCLE_STATES_UPDATE,
      PERMISSIONS.LIFECYCLE_STATES_DELETE,
      PERMISSIONS.LIFECYCLE_TRANSITIONS_VIEW,
      PERMISSIONS.LIFECYCLE_TRANSITIONS_CREATE,
      PERMISSIONS.LIFECYCLE_TRANSITIONS_UPDATE,
      PERMISSIONS.LIFECYCLE_TRANSITIONS_DELETE,
      PERMISSIONS.FIELD_DEFINITIONS_VIEW,
      PERMISSIONS.FIELD_DEFINITIONS_CREATE,
      PERMISSIONS.FIELD_DEFINITIONS_UPDATE,
      PERMISSIONS.FIELD_DEFINITIONS_DELETE,
      PERMISSIONS.FIELD_DEFINITIONS_MANAGE,
    ],
  },
  {
    id: "asset-management",
    label: "Asset Management",
    description:
      "Asset categories, models, assets, assignments, and warranties",
    icon: "Package",
    permissions: [
      PERMISSIONS.ASSET_CATEGORIES_VIEW,
      PERMISSIONS.ASSET_CATEGORIES_CREATE,
      PERMISSIONS.ASSET_CATEGORIES_UPDATE,
      PERMISSIONS.ASSET_CATEGORIES_DELETE,
      PERMISSIONS.ASSET_CATEGORIES_MANAGE,
      PERMISSIONS.ASSET_CATEGORY_FIELDS_VIEW,
      PERMISSIONS.ASSET_CATEGORY_FIELDS_CREATE,
      PERMISSIONS.ASSET_CATEGORY_FIELDS_UPDATE,
      PERMISSIONS.ASSET_CATEGORY_FIELDS_DELETE,
      PERMISSIONS.ASSET_CATEGORY_FIELDS_MANAGE,
      PERMISSIONS.ASSET_MODELS_VIEW,
      PERMISSIONS.ASSET_MODELS_CREATE,
      PERMISSIONS.ASSET_MODELS_UPDATE,
      PERMISSIONS.ASSET_MODELS_DELETE,
      PERMISSIONS.ASSET_MODELS_MANAGE,
      PERMISSIONS.ASSETS_VIEW,
      PERMISSIONS.ASSETS_CREATE,
      PERMISSIONS.ASSETS_UPDATE,
      PERMISSIONS.ASSETS_DELETE,
      PERMISSIONS.ASSETS_CHECKOUT,
      PERMISSIONS.ASSETS_MANAGE,
      PERMISSIONS.ASSET_ASSIGNMENTS_VIEW,
      PERMISSIONS.ASSET_ASSIGNMENTS_CREATE,
      PERMISSIONS.ASSET_ASSIGNMENTS_UPDATE,
      PERMISSIONS.ASSET_ASSIGNMENTS_DELETE,
      PERMISSIONS.ASSET_ASSIGNMENTS_MANAGE,
      PERMISSIONS.WARRANTIES_VIEW,
      PERMISSIONS.WARRANTIES_CREATE,
      PERMISSIONS.WARRANTIES_UPDATE,
      PERMISSIONS.WARRANTIES_DELETE,
      PERMISSIONS.WARRANTIES_MANAGE,
    ],
  },
  {
    id: "maintenance",
    label: "Maintenance Management",
    description: "Preventive maintenance schedules and maintenance records",
    icon: "Wrench",
    permissions: [
      PERMISSIONS.MAINTENANCE_SCHEDULES_VIEW,
      PERMISSIONS.MAINTENANCE_SCHEDULES_CREATE,
      PERMISSIONS.MAINTENANCE_SCHEDULES_UPDATE,
      PERMISSIONS.MAINTENANCE_SCHEDULES_DELETE,
      PERMISSIONS.MAINTENANCE_SCHEDULES_MANAGE,
      PERMISSIONS.MAINTENANCE_RECORDS_VIEW,
      PERMISSIONS.MAINTENANCE_RECORDS_CREATE,
      PERMISSIONS.MAINTENANCE_RECORDS_UPDATE,
      PERMISSIONS.MAINTENANCE_RECORDS_DELETE,
      PERMISSIONS.MAINTENANCE_RECORDS_PERFORM,
      PERMISSIONS.MAINTENANCE_RECORDS_MANAGE,
    ],
  },
  {
    id: "inventory",
    label: "Inventory Management",
    description: "Stock locations and stock movements tracking",
    icon: "Warehouse",
    permissions: [
      PERMISSIONS.STOCK_LOCATIONS_VIEW,
      PERMISSIONS.STOCK_LOCATIONS_CREATE,
      PERMISSIONS.STOCK_LOCATIONS_UPDATE,
      PERMISSIONS.STOCK_LOCATIONS_DELETE,
      PERMISSIONS.STOCK_LOCATIONS_MANAGE,
      PERMISSIONS.STOCK_MOVEMENTS_VIEW,
      PERMISSIONS.STOCK_MOVEMENTS_CREATE,
      PERMISSIONS.STOCK_MOVEMENTS_DELETE,
      PERMISSIONS.STOCK_MOVEMENTS_VOID,
      PERMISSIONS.STOCK_MOVEMENTS_MANAGE,
    ],
  },
  {
    id: "asset-operations",
    label: "Asset Operations",
    description: "Asset disposals, kits, and reservations",
    icon: "Activity",
    permissions: [
      PERMISSIONS.ASSET_DISPOSALS_VIEW,
      PERMISSIONS.ASSET_DISPOSALS_CREATE,
      PERMISSIONS.ASSET_DISPOSALS_UPDATE,
      PERMISSIONS.ASSET_DISPOSALS_DELETE,
      PERMISSIONS.ASSET_DISPOSALS_APPROVE,
      PERMISSIONS.ASSET_DISPOSALS_REJECT,
      PERMISSIONS.ASSET_DISPOSALS_START,
      PERMISSIONS.ASSET_DISPOSALS_COMPLETE,
      PERMISSIONS.ASSET_DISPOSALS_CANCEL,
      PERMISSIONS.ASSET_DISPOSALS_MANAGE,
      PERMISSIONS.ASSET_KITS_VIEW,
      PERMISSIONS.ASSET_KITS_CREATE,
      PERMISSIONS.ASSET_KITS_UPDATE,
      PERMISSIONS.ASSET_KITS_DELETE,
      PERMISSIONS.ASSET_KITS_CHECKOUT,
      PERMISSIONS.ASSET_KITS_RETURN,
      PERMISSIONS.ASSET_KITS_MANAGE,
      PERMISSIONS.ASSET_RESERVATIONS_VIEW,
      PERMISSIONS.ASSET_RESERVATIONS_CREATE,
      PERMISSIONS.ASSET_RESERVATIONS_UPDATE,
      PERMISSIONS.ASSET_RESERVATIONS_DELETE,
      PERMISSIONS.ASSET_RESERVATIONS_CANCEL,
      PERMISSIONS.ASSET_RESERVATIONS_CONFIRM,
      PERMISSIONS.ASSET_RESERVATIONS_MANAGE,
    ],
  },
  {
    id: "cmdb",
    label: "CMDB (Configuration Management)",
    description:
      "Configuration items, relationships, CI classes, and relationship types",
    icon: "Network",
    permissions: [
      PERMISSIONS.CI_CLASSES_VIEW,
      PERMISSIONS.CI_CLASSES_CREATE,
      PERMISSIONS.CI_CLASSES_UPDATE,
      PERMISSIONS.CI_CLASSES_DELETE,
      PERMISSIONS.CI_CLASSES_MANAGE,
      PERMISSIONS.CI_CLASS_FIELDS_VIEW,
      PERMISSIONS.CI_CLASS_FIELDS_CREATE,
      PERMISSIONS.CI_CLASS_FIELDS_UPDATE,
      PERMISSIONS.CI_CLASS_FIELDS_DELETE,
      PERMISSIONS.CI_CLASS_FIELDS_MANAGE,
      PERMISSIONS.CONFIGURATION_ITEMS_VIEW,
      PERMISSIONS.CONFIGURATION_ITEMS_CREATE,
      PERMISSIONS.CONFIGURATION_ITEMS_UPDATE,
      PERMISSIONS.CONFIGURATION_ITEMS_DELETE,
      PERMISSIONS.CONFIGURATION_ITEMS_MANAGE,
      PERMISSIONS.CI_RELATIONSHIPS_VIEW,
      PERMISSIONS.CI_RELATIONSHIPS_CREATE,
      PERMISSIONS.CI_RELATIONSHIPS_UPDATE,
      PERMISSIONS.CI_RELATIONSHIPS_DELETE,
      PERMISSIONS.CI_RELATIONSHIPS_MANAGE,
      PERMISSIONS.RELATIONSHIP_TYPES_VIEW,
      PERMISSIONS.RELATIONSHIP_TYPES_CREATE,
      PERMISSIONS.RELATIONSHIP_TYPES_UPDATE,
      PERMISSIONS.RELATIONSHIP_TYPES_DELETE,
      PERMISSIONS.RELATIONSHIP_TYPES_MANAGE,
      PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_VIEW,
      PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_CREATE,
      PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_UPDATE,
      PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_DELETE,
      PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_MANAGE,
    ],
  },
  {
    id: "contracts",
    label: "Contract Management",
    description: "Contract types, contracts, and linked objects",
    icon: "FileText",
    permissions: [
      PERMISSIONS.CONTRACT_TYPES_VIEW,
      PERMISSIONS.CONTRACT_TYPES_CREATE,
      PERMISSIONS.CONTRACT_TYPES_UPDATE,
      PERMISSIONS.CONTRACT_TYPES_DELETE,
      PERMISSIONS.CONTRACT_TYPES_MANAGE,
      PERMISSIONS.CONTRACTS_VIEW,
      PERMISSIONS.CONTRACTS_CREATE,
      PERMISSIONS.CONTRACTS_UPDATE,
      PERMISSIONS.CONTRACTS_DELETE,
      PERMISSIONS.CONTRACTS_MANAGE,
      PERMISSIONS.CONTRACT_LINKED_OBJECTS_VIEW,
      PERMISSIONS.CONTRACT_LINKED_OBJECTS_CREATE,
      PERMISSIONS.CONTRACT_LINKED_OBJECTS_UPDATE,
      PERMISSIONS.CONTRACT_LINKED_OBJECTS_DELETE,
      PERMISSIONS.CONTRACT_LINKED_OBJECTS_MANAGE,
    ],
  },
  {
    id: "licenses",
    label: "License Management",
    description:
      "License products, entitlements, allocations, and custom fields",
    icon: "Key",
    permissions: [
      PERMISSIONS.LICENSE_PRODUCTS_VIEW,
      PERMISSIONS.LICENSE_PRODUCTS_CREATE,
      PERMISSIONS.LICENSE_PRODUCTS_UPDATE,
      PERMISSIONS.LICENSE_PRODUCTS_DELETE,
      PERMISSIONS.LICENSE_PRODUCTS_MANAGE,
      PERMISSIONS.LICENSE_PRODUCT_FIELDS_VIEW,
      PERMISSIONS.LICENSE_PRODUCT_FIELDS_CREATE,
      PERMISSIONS.LICENSE_PRODUCT_FIELDS_UPDATE,
      PERMISSIONS.LICENSE_PRODUCT_FIELDS_DELETE,
      PERMISSIONS.LICENSE_PRODUCT_FIELDS_MANAGE,
      PERMISSIONS.LICENSE_ENTITLEMENTS_VIEW,
      PERMISSIONS.LICENSE_ENTITLEMENTS_CREATE,
      PERMISSIONS.LICENSE_ENTITLEMENTS_UPDATE,
      PERMISSIONS.LICENSE_ENTITLEMENTS_DELETE,
      PERMISSIONS.LICENSE_ENTITLEMENTS_MANAGE,
      PERMISSIONS.LICENSE_ALLOCATIONS_VIEW,
      PERMISSIONS.LICENSE_ALLOCATIONS_CREATE,
      PERMISSIONS.LICENSE_ALLOCATIONS_UPDATE,
      PERMISSIONS.LICENSE_ALLOCATIONS_DELETE,
      PERMISSIONS.LICENSE_ALLOCATIONS_DEALLOCATE,
      PERMISSIONS.LICENSE_ALLOCATIONS_REACTIVATE,
      PERMISSIONS.LICENSE_ALLOCATIONS_MANAGE,
    ],
  },
  {
    id: "service-management",
    label: "Service Management",
    description: "IT services, business processes, and service catalog",
    icon: "Server",
    permissions: [
      PERMISSIONS.SERVICES_VIEW,
      PERMISSIONS.SERVICES_CREATE,
      PERMISSIONS.SERVICES_UPDATE,
      PERMISSIONS.SERVICES_DELETE,
      PERMISSIONS.SERVICES_RETIRE,
      PERMISSIONS.SERVICES_MANAGE,
      PERMISSIONS.BUSINESS_PROCESSES_VIEW,
      PERMISSIONS.BUSINESS_PROCESSES_CREATE,
      PERMISSIONS.BUSINESS_PROCESSES_UPDATE,
      PERMISSIONS.BUSINESS_PROCESSES_DELETE,
      PERMISSIONS.BUSINESS_PROCESSES_MANAGE,
    ],
  },
  {
    id: "governance",
    label: "Governance & Compliance",
    description:
      "Data governance, data domains, ownerships, and verification campaigns (SAMA)",
    icon: "Shield",
    permissions: [
      PERMISSIONS.DATA_DOMAINS_VIEW,
      PERMISSIONS.DATA_DOMAINS_CREATE,
      PERMISSIONS.DATA_DOMAINS_UPDATE,
      PERMISSIONS.DATA_DOMAINS_DELETE,
      PERMISSIONS.DATA_DOMAINS_MANAGE,
      PERMISSIONS.DATA_OWNERSHIPS_VIEW,
      PERMISSIONS.DATA_OWNERSHIPS_CREATE,
      PERMISSIONS.DATA_OWNERSHIPS_UPDATE,
      PERMISSIONS.DATA_OWNERSHIPS_DELETE,
      PERMISSIONS.DATA_OWNERSHIPS_MANAGE,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_VIEW,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_CREATE,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_UPDATE,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_DELETE,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_START,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_COMPLETE,
      PERMISSIONS.VERIFICATION_CAMPAIGNS_MANAGE,
      PERMISSIONS.VERIFICATION_ITEMS_VIEW,
      PERMISSIONS.VERIFICATION_ITEMS_UPDATE,
      PERMISSIONS.VERIFICATION_ITEMS_VERIFY,
      PERMISSIONS.VERIFICATION_ITEMS_FLAG_EXCEPTION,
      PERMISSIONS.VERIFICATION_ITEMS_MANAGE,
    ],
  },
  {
    id: "intune-mdm",
    label: "Intune & MDM",
    description:
      "Microsoft Intune device sync, compliance tracking, and asset/person reconciliation",
    icon: "Smartphone",
    permissions: [
      PERMISSIONS.INTUNE_DEVICES_VIEW,
      PERMISSIONS.INTUNE_DEVICES_SYNC,
      PERMISSIONS.INTUNE_DEVICES_LINK,
      PERMISSIONS.INTUNE_DEVICES_MANAGE,
      PERMISSIONS.INTUNE_COMPLIANCE_VIEW,
      PERMISSIONS.INTUNE_SYNC_LOGS_VIEW,
    ],
  },
  {
    id: "oci-cloud-sync",
    label: "OCI Cloud Sync",
    description:
      "Oracle Cloud Infrastructure resource sync, inventory tracking, and sync logs",
    icon: "Cloud",
    permissions: [
      PERMISSIONS.OCI_SYNC_VIEW,
      PERMISSIONS.OCI_SYNC_TRIGGER,
      PERMISSIONS.OCI_SYNC_LOGS_VIEW,
    ],
  },
  {
    id: "attachments",
    label: "Attachments & Documents",
    description:
      "Attachment types and file attachments for compliance documentation",
    icon: "Paperclip",
    permissions: [
      PERMISSIONS.ATTACHMENT_TYPES_VIEW,
      PERMISSIONS.ATTACHMENT_TYPES_CREATE,
      PERMISSIONS.ATTACHMENT_TYPES_UPDATE,
      PERMISSIONS.ATTACHMENT_TYPES_DELETE,
      PERMISSIONS.ATTACHMENT_TYPES_MANAGE,
      PERMISSIONS.ATTACHMENTS_VIEW,
      PERMISSIONS.ATTACHMENTS_CREATE,
      PERMISSIONS.ATTACHMENTS_UPDATE,
      PERMISSIONS.ATTACHMENTS_DELETE,
      PERMISSIONS.ATTACHMENTS_MANAGE,
    ],
  },
  {
    id: "exchange-rates",
    label: "Exchange Rates",
    description: "Multi-currency support and exchange rate management",
    icon: "DollarSign",
    permissions: [
      PERMISSIONS.FX_RATES_VIEW,
      PERMISSIONS.FX_RATES_CREATE,
      PERMISSIONS.FX_RATES_UPDATE,
      PERMISSIONS.FX_RATES_DELETE,
      PERMISSIONS.FX_RATES_MANAGE,
      PERMISSIONS.FX_RATES_CONVERT,
    ],
  },
  {
    id: "workflow-engine",
    label: "Workflow Engine",
    description:
      "Forms, workflow definitions, requests, approvals, inbox, notifications, and workflow administration",
    icon: "GitBranch",
    // Keep new workflow permissions discoverable without updating this group manually.
    permissions: Object.values(PERMISSIONS).filter((permission) =>
      permission.startsWith("workflows-"),
    ),
  },
  {
    id: "knowledge-base",
    label: "Knowledge Base",
    description:
      "Policies and articles: read, write, publish, archive, and restricted content",
    icon: "BookOpen",
    permissions: Object.values(PERMISSIONS).filter((permission) =>
      permission.startsWith("knowledge-base:"),
    ),
  },
  {
    id: "development",
    label: "Development & Testing",
    description: "Task management and development-related permissions",
    icon: "Code",
    permissions: [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_CREATE,
      PERMISSIONS.TASKS_UPDATE,
      PERMISSIONS.TASKS_UPDATE_OWN,
      PERMISSIONS.TASKS_DELETE,
      PERMISSIONS.TASKS_DELETE_OWN,
    ],
  },
];

// Ensure every declared permission can be assigned through the Roles UI.
// Historically, new permissions without a matching category were omitted here.
const categorizedPermissions = new Set(
  PERMISSION_GROUPS.flatMap((group) => group.permissions),
);
const uncategorizedPermissions = Object.values(PERMISSIONS).filter(
  (permission) => !categorizedPermissions.has(permission),
);

if (uncategorizedPermissions.length > 0) {
  PERMISSION_GROUPS.push({
    id: "other-permissions",
    label: "Other Permissions",
    description:
      "Available permissions not yet assigned to a dedicated category",
    icon: "List",
    permissions: uncategorizedPermissions,
  });
}

/**
 * Get all permissions in a flat array
 */
export function getAllGroupedPermissions(): PermissionKey[] {
  return PERMISSION_GROUPS.flatMap((group) => group.permissions);
}

/**
 * Get group by permission key
 */
export function getGroupByPermission(
  permission: PermissionKey,
): PermissionGroup | undefined {
  return PERMISSION_GROUPS.find((group) =>
    group.permissions.includes(permission),
  );
}

/**
 * Get permissions by group ID
 */
export function getPermissionsByGroupId(groupId: string): PermissionKey[] {
  const group = PERMISSION_GROUPS.find((g) => g.id === groupId);
  return group?.permissions ?? [];
}

/**
 * Check if a permission is in a specific group
 */
export function isPermissionInGroup(
  permission: PermissionKey,
  groupId: string,
): boolean {
  const group = PERMISSION_GROUPS.find((g) => g.id === groupId);
  return group?.permissions.includes(permission) ?? false;
}

/**
 * Get permission count by group
 */
export function getGroupPermissionCount(groupId: string): number {
  const group = PERMISSION_GROUPS.find((g) => g.id === groupId);
  return group?.permissions.length ?? 0;
}
