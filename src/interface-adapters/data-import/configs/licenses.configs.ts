import type { EntityConfig } from "@/lib/data-import/entity-config.types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { bulkCreateLicenseProductsAction } from "@/interface-adapters/controllers/license-product.controller";
import { bulkCreateLicenseProductFieldsAction } from "@/interface-adapters/controllers/license-product-field.controller";
import { bulkCreateLicenseEntitlementsAction } from "@/interface-adapters/controllers/license-entitlement.controller";
import { bulkCreateLicenseAllocationsAction } from "@/interface-adapters/controllers/license-allocation.controller";
import {
  lookupField,
  nameField,
  dateField,
  notesField,
  booleanField,
  codeField,
  descriptionField,
  enumField,
} from "@/lib/data-import/field-builders";

export const LICENSES_ENTITY_CONFIGS: Record<string, EntityConfig> = {
  // ========================================
  // LICENSE_PRODUCT
  // ========================================
  LICENSE_PRODUCT: {
    key: "LICENSE_PRODUCT",
    name: "License Products",
    tableName: "LicenseProduct",
    description: "Software license products",
    category: "LICENSES",
    featureFlag: FEATURE_FLAGS.LICENSES,
    permission: PERMISSIONS.LICENSE_PRODUCTS_CREATE,
    viewPermission: PERMISSIONS.LICENSE_PRODUCTS_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name", "vendorId", "metricType"],
    lookupFields: ["vendorId", "lifecycleModelId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateLicenseProductsAction,
    icon: "Key",
    color: "#f59e0b",
    fields: [
      codeField({
        entityName: "License Product",
        examples: ["MSFT-365-E3", "ADOBE-CC-PRO", "VMWARE-VSPHERE"],
      }),
      nameField({
        fieldName: "name",
        label: "Product Name",
        required: true,
        examples: [
          "Microsoft 365 E3",
          "Adobe Creative Cloud Pro",
          "VMware vSphere",
        ],
      }),
      descriptionField({ maxLength: 2000 }),
      lookupField({
        name: "vendorId",
        label: "Vendor Code",
        required: true,
        lookupTarget: "Vendor",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["MSFT", "ADOBE", "VMWARE"],
        description: "License vendor/publisher",
      }),
      enumField({
        name: "metricType",
        label: "License Metric",
        required: true,
        enum: [
          "USER",
          "DEVICE",
          "PROCESSOR",
          "CORE",
          "CONCURRENT",
          "NAMED_USER",
          "ENTERPRISE",
          "OTHER",
        ],
        description: "How licenses are counted/measured",
      }),
      lookupField({
        name: "lifecycleModelId",
        label: "Lifecycle Model Code",
        required: false,
        lookupTarget: "LifecycleModel",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["SOFTWARE-STD"],
        description: "Lifecycle management model",
        autoMap: ["lifecycle", "lifecycle_model", "lifecycle_code"],
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Product Code must be unique (auto-generated if not provided)
- Vendor must exist in the system
- Metric Type is required: USER, DEVICE, PROCESSOR, CORE, CONCURRENT, NAMED_USER, ENTERPRISE, OTHER
- Lifecycle Model must exist if provided
    `.trim(),
  },

  // ========================================
  // LICENSE_PRODUCT_FIELD
  // ========================================
  LICENSE_PRODUCT_FIELD: {
    key: "LICENSE_PRODUCT_FIELD",
    name: "License Product Fields",
    tableName: "LicenseProductField",
    description: "Custom fields for license products",
    category: "LICENSES",
    featureFlag: FEATURE_FLAGS.LICENSES,
    permission: PERMISSIONS.LICENSE_PRODUCT_FIELDS_CREATE,
    viewPermission: PERMISSIONS.LICENSE_PRODUCT_FIELDS_VIEW,
    uniqueFields: [],
    requiredFields: ["licenseProductId", "fieldDefinitionId"],
    lookupFields: ["licenseProductId", "fieldDefinitionId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateLicenseProductFieldsAction,
    icon: "ListTree",
    color: "#f59e0b",
    fields: [
      lookupField({
        name: "licenseProductId",
        label: "License Product Code",
        required: true,
        lookupTarget: "LicenseProduct",
        lookupField: "productCode",
        lookupDisplayField: "productName",
        examples: ["MSFT-SQL-STD", "ADOBE-CC"],
        description: "License product to add field to",
      }),
      lookupField({
        name: "fieldDefinitionId",
        label: "Field Definition Name",
        required: true,
        lookupTarget: "CustomFieldDefinition",
        lookupField: "name",
        lookupDisplayField: "label",
        examples: ["activation_key", "license_server"],
        description: "Custom field definition",
      }),
      booleanField({
        name: "isRequired",
        label: "Is Required",
        defaultValue: false,
        description: "Is field required for this product?",
      }),
      booleanField({
        name: "isVisible",
        label: "Is Visible",
        defaultValue: true,
        description: "Show field in UI?",
      }),
      {
        name: "uiOrder",
        label: "UI Order",
        type: "number",
        required: false,
        min: 0,
        defaultValue: 0,
        examples: ["0", "10", "100"],
        description: "Display order in UI",
        autoMap: ["ui_order", "display_order", "sort_order"],
      },
    ],
    templateInstructions: `
**Important Notes:**
- License Product and Field Definition must exist
- UI Order determines field display sequence (0 = first)
- Default Value is JSON format
    `.trim(),
  },

  // ========================================
  // LICENSE_ENTITLEMENT
  // ========================================
  LICENSE_ENTITLEMENT: {
    key: "LICENSE_ENTITLEMENT",
    name: "License Entitlements",
    tableName: "LicenseEntitlement",
    description: "Purchased license entitlements",
    category: "LICENSES",
    featureFlag: FEATURE_FLAGS.LICENSES,
    permission: PERMISSIONS.LICENSE_ENTITLEMENTS_CREATE,
    viewPermission: PERMISSIONS.LICENSE_ENTITLEMENTS_VIEW,
    uniqueFields: [],
    requiredFields: ["licenseProductId", "purchasedQuantity", "effectiveStart"],
    lookupFields: ["licenseProductId", "contractId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateLicenseEntitlementsAction,
    icon: "Key",
    color: "#8b5cf6",
    fields: [
      lookupField({
        name: "licenseProductId",
        label: "License Product Code",
        required: true,
        lookupTarget: "LicenseProduct",
        lookupField: "productCode",
        lookupDisplayField: "productName",
        examples: ["MSFT-SQL-STD", "ADOBE-CC"],
        description: "Licensed product",
      }),
      lookupField({
        name: "contractId",
        label: "Contract Reference",
        required: false,
        lookupTarget: "Contract",
        lookupField: "referenceNumber",
        lookupDisplayField: "title",
        examples: ["CONT-2024-001"],
        description: "Associated contract (optional)",
      }),
      {
        name: "purchasedQuantity",
        label: "Purchased Quantity",
        type: "number",
        required: true,
        min: 1,
        examples: ["10", "100", "1000"],
        description: "Number of licenses purchased",
        autoMap: ["purchased_quantity", "quantity", "count", "licenses"],
      },
      dateField({
        name: "effectiveStart",
        label: "Effective Start",
        required: true,
        autoMap: ["effective_start", "start_date", "valid_from"],
      }),
      dateField({
        name: "effectiveEnd",
        label: "Effective End",
        required: false,
        autoMap: ["effective_end", "end_date", "valid_to", "expiry_date"],
      }),
      notesField({ maxLength: 5000 }),
    ],
    businessRules: [
      {
        name: "effectiveEndAfterStart",
        description: "Effective end must be after start",
        validate: (row: Record<string, unknown>) => {
          if (row.effectiveEnd && row.effectiveStart) {
            const start = new Date(row.effectiveStart as string);
            const end = new Date(row.effectiveEnd as string);
            return end > start;
          }
          return true;
        },
        message: "Effective end date must be after effective start date",
        severity: "error",
      },
    ],
    templateInstructions: `
**Important Notes:**
- License Product must exist in system
- Purchased Quantity must be a positive integer
- Effective Start is the license activation date
- Leave Effective End empty for perpetual licenses
- Effective End must be after Effective Start
    `.trim(),
  },

  // ========================================
  // LICENSE_ALLOCATION
  // ========================================
  LICENSE_ALLOCATION: {
    key: "LICENSE_ALLOCATION",
    name: "License Allocations",
    tableName: "LicenseAllocation",
    description: "License allocations to persons/CIs/assets",
    category: "LICENSES",
    featureFlag: FEATURE_FLAGS.LICENSES,
    permission: PERMISSIONS.LICENSE_ALLOCATIONS_CREATE,
    viewPermission: PERMISSIONS.LICENSE_ALLOCATIONS_VIEW,
    uniqueFields: [],
    requiredFields: [
      "licenseEntitlementId",
      "targetType",
      "targetId",
      "allocatedQuantity",
    ],
    lookupFields: ["licenseEntitlementId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateLicenseAllocationsAction,
    icon: "UserCheck",
    color: "#10b981",
    fields: [
      {
        name: "licenseEntitlementId",
        label: "License Entitlement ID",
        type: "string",
        required: true,
        examples: ["12345678-1234-1234-1234-123456789012"],
        description:
          "License entitlement ID (UUID) - lookup not supported, use UUID directly",
        autoMap: ["license_entitlement_id", "entitlement_id", "license_id"],
      },
      enumField({
        name: "targetType",
        label: "Target Type",
        required: true,
        enum: ["PERSON", "CI", "ASSET"],
        description: "Type of allocation target",
      }),
      {
        name: "targetId",
        label: "Target ID",
        type: "string",
        required: true,
        examples: ["12345678-1234-1234-1234-123456789012"],
        description: "UUID of target (Person, CI, or Asset)",
        autoMap: ["target_id", "allocated_to", "user_id"],
      },
      {
        name: "allocatedQuantity",
        label: "Allocated Quantity",
        type: "number",
        required: true,
        min: 1,
        examples: ["1", "5", "10"],
        description: "Number of licenses allocated",
        autoMap: ["allocated_quantity", "quantity", "count"],
      },
      notesField({ maxLength: 5000 }),
    ],
    templateInstructions: `
**Important Notes:**
- License Entitlement ID must be a valid UUID
- Target Type: PERSON (user), CI (configuration item), or ASSET (hardware/software)
- Target ID must be a valid UUID of the target object
- Allocated Quantity cannot exceed available entitlement
- Examples:
  - PERSON: Allocate Microsoft Office to john.doe@barq.com
  - CI: Allocate SQL Server to database server CI
  - ASSET: Allocate Adobe CC to laptop asset
    `.trim(),
  },
};
