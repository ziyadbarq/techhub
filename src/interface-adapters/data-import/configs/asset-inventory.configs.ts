import type { EntityConfig } from "@/lib/data-import/entity-config.types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import {
  bulkCreateAssetsAction,
  checkAssetDuplicatesAction,
  bulkUpsertAssetsAction,
} from "@/interface-adapters/controllers/asset.controller";
import {
  bulkCreateAssetCategoriesAction,
  checkAssetCategoryDuplicatesAction,
  bulkUpsertAssetCategoriesAction,
} from "@/interface-adapters/controllers/asset-category.controller";
import {
  bulkCreateAssetModelsAction,
  checkAssetModelDuplicatesAction,
  bulkUpsertAssetModelsAction,
} from "@/interface-adapters/controllers/asset-model.controller";
import {
  bulkCreateStockLocationsAction,
  checkStockLocationDuplicatesAction,
  bulkUpsertStockLocationsAction,
} from "@/interface-adapters/controllers/stock-location.controller";
import { bulkCreateAssetAssignmentsAction } from "@/interface-adapters/controllers/asset-assignment.controller";
import { bulkCreateWarrantiesAction } from "@/interface-adapters/controllers/warranty.controller";
import { bulkCreateMaintenanceSchedulesAction } from "@/interface-adapters/controllers/maintenance-schedule.controller";
import { bulkCreateMaintenanceRecordsAction } from "@/interface-adapters/controllers/maintenance-record.controller";
import { bulkCreateStockMovementsAction } from "@/interface-adapters/controllers/stock-movement.controller";
import {
  lookupField,
  nameField,
  pastDateField,
  dateField,
  currencyField,
  currencyCodeField,
  notesField,
  serialNumberField,
  booleanField,
  codeField,
  descriptionField,
  enumField,
  STANDARD_SANITIZATION,
} from "@/lib/data-import/field-builders";

export const ASSET_INVENTORY_ENTITY_CONFIGS: Record<string, EntityConfig> = {
  // ========================================
  // ASSET
  // ========================================
  ASSET: {
    key: "ASSET",
    name: "Assets",
    tableName: "Asset",
    description: "IT assets, hardware, and equipment",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.ASSETS,
    permission: PERMISSIONS.ASSETS_CREATE,
    viewPermission: PERMISSIONS.ASSETS_VIEW,
    uniqueFields: ["serialNumber", "assetTag"], // serialNumber is primary for duplicate detection
    requiredFields: ["assetCategoryId"],
    lookupFields: [
      "assetCategoryId",
      "assetModelId",
      "vendorId",
      "currentStockLocationId",
      "lifecycleStateId",
    ],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateAssetsAction,
    checkDuplicatesAction: checkAssetDuplicatesAction,
    bulkUpsertAction: bulkUpsertAssetsAction,
    icon: "Package",
    color: "#3b82f6",
    fields: [
      // Unique identifier (auto-generated if not provided)
      {
        name: "assetTag",
        label: "Asset Tag",
        type: "string",
        required: false,
        unique: true,
        autoGenerate: true,
        maxLength: 50,
        pattern: /^[A-Z0-9_-]*$/,
        sanitization: STANDARD_SANITIZATION.CODE,
        examples: ["LAP-001", "SRV-042", "MON-123"],
        description: "Unique asset identifier (auto-generated if empty)",
        autoMap: ["asset_tag", "tag", "asset_id", "assetId"],
      },
      // Lookups
      lookupField({
        name: "assetCategoryId",
        label: "Asset Category Code",
        required: true,
        lookupTarget: "AssetCategory",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["LAPTOP", "SERVER", "MONITOR"],
        description: "Asset category code from system",
        autoMap: ["category", "category_code", "assetCategory"],
      }),
      lookupField({
        name: "assetModelId",
        label: "Asset Model Code",
        required: false,
        lookupTarget: "AssetModel",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DELL-LAT-7490", "HP-ELITE-G8"],
        description: "Asset model code from system",
        autoMap: ["model", "model_code", "assetModel"],
      }),
      lookupField({
        name: "vendorId",
        label: "Vendor Code",
        required: false,
        lookupTarget: "Vendor",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DELL", "HP", "LENOVO"],
        description: "Vendor code from system",
        autoMap: ["vendor", "vendor_code", "supplier"],
      }),
      // Asset details
      serialNumberField({ required: false, maxLength: 100 }),
      pastDateField({
        name: "purchaseDate",
        label: "Purchase Date",
        autoMap: ["purchase_date", "date_purchased", "bought_date"],
      }),
      currencyField({
        name: "purchaseCost",
        label: "Purchase Price",
      }),
      currencyCodeField(),
      // Location and state
      lookupField({
        name: "currentStockLocationId",
        label: "Stock Location Code",
        required: false,
        lookupTarget: "StockLocation",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["WH-01", "DC-MAIN"],
        description: "Current stock location code",
        autoMap: [
          "location",
          "stock_location",
          "warehouse",
          "currentStockLocation",
        ],
      }),
      lookupField({
        name: "lifecycleStateId",
        label: "Lifecycle State Code",
        required: false,
        lookupTarget: "LifecycleState",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["IN_STOCK", "IN_USE", "RETIRED"],
        description: "Current lifecycle state code",
        autoMap: ["state", "status", "lifecycle_state", "lifecycleState"],
      }),
      // Owner - resolves to a Person by email. Not a column on Asset; the
      // bulk create action reads this field and creates a corresponding
      // PERSON AssetAssignment after the asset row is inserted.
      {
        ...lookupField({
          name: "ownerPersonId",
          label: "Owner Email",
          required: false,
          lookupTarget: "Person",
          lookupField: "email",
          lookupDisplayField: "email",
          examples: ["ahmed@barq.com", "sara@barq.com"],
          description:
            "Email of the person who owns/uses this asset. Creates an AssetAssignment.",
          autoMap: [
            "owner",
            "owner_email",
            "ownerEmail",
            "assignee",
            "assignee_email",
            "assigneeEmail",
            "assigned_to",
            "assignedTo",
            "user_email",
            "userEmail",
          ],
        }),
        // Emails are case-sensitive lookups; override the default
        // uppercase sanitizer to keep the value lowercase.
        sanitization: [{ operation: "trim" }, { operation: "lowercase" }],
      },
      notesField(),
    ],
    businessRules: [],
    templateInstructions: `
**Important Notes:**
- Asset Tag must be unique across all assets
- Asset Category Code must exist in the system (e.g., LAPTOP, SERVER, MONITOR)
- All lookup codes (Category, Model, Vendor, Location, State) must match existing records
- Dates should be in YYYY-MM-DD format
- Purchase price should be a positive number
- Currency defaults to SAR if not specified
- **Owner Email** (optional): the person the asset is assigned to. Must
  match an existing Person's email. Creates a PERSON assignment after the
  asset is created.
    `.trim(),
  },

  // ========================================
  // ASSET_CATEGORY
  // ========================================
  ASSET_CATEGORY: {
    key: "ASSET_CATEGORY",
    name: "Asset Categories",
    tableName: "AssetCategory",
    description: "Asset classification categories",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.ASSETS,
    permission: PERMISSIONS.ASSET_CATEGORIES_CREATE,
    viewPermission: PERMISSIONS.ASSET_CATEGORIES_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name"],
    lookupFields: ["parentCategoryId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateAssetCategoriesAction,
    checkDuplicatesAction: checkAssetCategoryDuplicatesAction,
    bulkUpsertAction: bulkUpsertAssetCategoriesAction,
    icon: "FolderTree",
    color: "#6366f1",
    fields: [
      codeField({
        entityName: "Asset Category",
        examples: ["LAPTOP", "SERVER", "MONITOR", "NETWORK"],
      }),
      nameField({
        fieldName: "name",
        label: "Category Name",
        required: true,
        examples: ["Laptop Computers", "Server Hardware", "Network Equipment"],
      }),
      descriptionField({ maxLength: 1000 }),
      lookupField({
        name: "parentCategoryId",
        label: "Parent Category Code",
        required: false,
        lookupTarget: "AssetCategory",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["COMPUTER", "HARDWARE"],
        description: "Parent category in hierarchy",
        autoMap: ["parent", "parent_category", "parent_code"],
      }),
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether category is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Category Code must be unique (auto-generated if not provided)
- Parent Category must exist in the system (use parent's code)
- Categories can be hierarchical (e.g., HARDWARE > COMPUTER > LAPTOP)
    `.trim(),
  },

  // ========================================
  // ASSET_MODEL
  // ========================================
  ASSET_MODEL: {
    key: "ASSET_MODEL",
    name: "Asset Models",
    tableName: "AssetModel",
    description: "Specific models and SKUs of assets",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.ASSETS,
    permission: PERMISSIONS.ASSET_MODELS_CREATE,
    viewPermission: PERMISSIONS.ASSET_MODELS_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name", "assetCategoryId", "vendorId"],
    lookupFields: ["assetCategoryId", "vendorId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateAssetModelsAction,
    checkDuplicatesAction: checkAssetModelDuplicatesAction,
    bulkUpsertAction: bulkUpsertAssetModelsAction,
    icon: "Box",
    color: "#3b82f6",
    fields: [
      codeField({
        entityName: "Asset Model",
        examples: ["DELL-LAT-7490", "HP-ELITE-G8", "CISCO-2960X"],
      }),
      nameField({
        fieldName: "name",
        label: "Model Name",
        required: true,
        examples: ["Dell Latitude 7490", "HP EliteBook 840 G8"],
      }),
      descriptionField({ maxLength: 1000 }),
      lookupField({
        name: "assetCategoryId",
        label: "Asset Category Code",
        required: true,
        lookupTarget: "AssetCategory",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["LAPTOP", "SERVER"],
        description: "Asset category this model belongs to",
      }),
      lookupField({
        name: "vendorId",
        label: "Vendor Code",
        required: true,
        lookupTarget: "Vendor",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DELL", "HP", "CISCO"],
        description: "Manufacturer/vendor of this model",
      }),
      {
        name: "defaultWarrantyMonths",
        label: "Default Warranty (Months)",
        type: "number",
        required: false,
        min: 0,
        max: 120,
        examples: ["12", "24", "36"],
        description: "Standard warranty period in months",
        autoMap: ["warranty", "warranty_months", "default_warranty"],
      },
    ],
    templateInstructions: `
**Important Notes:**
- Model Code must be unique (auto-generated if not provided)
- Asset Category and Vendor must exist in the system
- Warranty months should be between 0 and 120
    `.trim(),
  },

  // ========================================
  // STOCK_LOCATION
  // ========================================
  STOCK_LOCATION: {
    key: "STOCK_LOCATION",
    name: "Stock Locations",
    tableName: "StockLocation",
    description: "Inventory storage locations",
    category: "INVENTORY",
    featureFlag: FEATURE_FLAGS.INVENTORY,
    permission: PERMISSIONS.STOCK_LOCATIONS_CREATE,
    viewPermission: PERMISSIONS.STOCK_LOCATIONS_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name"],
    lookupFields: ["locationId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateStockLocationsAction,
    checkDuplicatesAction: checkStockLocationDuplicatesAction,
    bulkUpsertAction: bulkUpsertStockLocationsAction,
    icon: "Warehouse",
    color: "#f59e0b",
    fields: [
      codeField({
        entityName: "Stock Location",
        examples: ["WH-01", "DC-MAIN", "STORE-RYD"],
      }),
      nameField({
        fieldName: "name",
        label: "Stock Location Name",
        required: true,
        examples: ["Main Warehouse", "Data Center Storage", "Riyadh Store"],
      }),
      descriptionField({ maxLength: 1000 }),
      lookupField({
        name: "locationId",
        label: "Physical Location Code",
        required: false,
        lookupTarget: "Location",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["RYD-HQ", "JED-01"],
        description: "Physical location where stock is stored",
        autoMap: ["location", "location_code", "site"],
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Stock Location Code must be unique (auto-generated if not provided)
- Physical Location must exist in the system (use location's code)
    `.trim(),
  },

  // ========================================
  // ASSET_ASSIGNMENT
  // ========================================
  ASSET_ASSIGNMENT: {
    key: "ASSET_ASSIGNMENT",
    name: "Asset Assignments",
    tableName: "AssetAssignment",
    description: "Asset assignments to persons/units/locations",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.ASSETS,
    permission: PERMISSIONS.ASSET_ASSIGNMENTS_CREATE,
    viewPermission: PERMISSIONS.ASSET_ASSIGNMENTS_VIEW,
    uniqueFields: [],
    requiredFields: ["assetId", "assigneeType", "assigneeId"],
    lookupFields: ["assetId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateAssetAssignmentsAction,
    icon: "UserCheck",
    color: "#6366f1",
    fields: [
      lookupField({
        name: "assetId",
        label: "Asset Tag",
        required: true,
        lookupTarget: "Asset",
        lookupField: "assetTag",
        lookupDisplayField: "assetTag",
        examples: ["LAP-001", "SRV-042"],
        description: "Asset to assign",
      }),
      enumField({
        name: "assigneeType",
        label: "Assignee Type",
        required: true,
        enum: ["PERSON", "ORG_UNIT", "LOCATION", "CI"],
        description: "Type of assignee",
      }),
      {
        name: "assigneeId",
        label: "Assignee Identifier",
        type: "string",
        required: true,
        maxLength: 255,
        sanitization: [{ operation: "trim" }],
        examples: ["user@barq.com", "IT-OPS", "RYD-HQ", "prod.db.primary"],
        description:
          "Email (for PERSON), Code (for ORG_UNIT/LOCATION), or CI Key (for CI)",
        autoMap: ["assignee_id", "assignee", "assigned_to"],
      },
      dateField({
        name: "startDate",
        label: "Start Date",
        required: false,
        autoMap: ["start_date", "assigned_date", "from_date"],
      }),
      dateField({
        name: "endDate",
        label: "End Date",
        required: false,
        autoMap: ["end_date", "return_date", "to_date"],
      }),
      booleanField({
        name: "isPrimary",
        label: "Primary Assignment",
        defaultValue: false,
        description: "Whether this is the primary assignment for the asset",
      }),
      notesField({ name: "note", maxLength: 5000 }),
    ],
    businessRules: [
      {
        name: "endDateAfterStart",
        description: "End date must be after start date if both provided",
        validate: (row: Record<string, unknown>) => {
          if (row.startDate && row.endDate) {
            const start = new Date(String(row.startDate));
            const end = new Date(String(row.endDate));
            return end > start;
          }
          return true;
        },
        message: "End date must be after start date",
        severity: "error",
      },
    ],
    templateInstructions: `
**Important Notes:**
- Asset must exist in the system (use asset tag)
- Assignee Type: PERSON (email), ORG_UNIT (code), LOCATION (code), CI (ciKey)
- Assignee ID format depends on type:
  - PERSON: email address (e.g., user@barq.com)
  - ORG_UNIT: unit code (e.g., IT-OPS)
  - LOCATION: location code (e.g., RYD-HQ)
  - CI: configuration item key (e.g., prod.db.primary)
- End Date must be after Start Date if both provided
    `.trim(),
  },

  // ========================================
  // WARRANTY
  // ========================================
  WARRANTY: {
    key: "WARRANTY",
    name: "Warranties",
    tableName: "Warranty",
    description: "Asset warranty records",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.WARRANTIES,
    permission: PERMISSIONS.WARRANTIES_CREATE,
    viewPermission: PERMISSIONS.WARRANTIES_VIEW,
    uniqueFields: [],
    requiredFields: ["assetId", "startDate", "endDate"],
    lookupFields: ["assetId", "vendorId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateWarrantiesAction,
    icon: "ShieldCheck",
    color: "#10b981",
    fields: [
      lookupField({
        name: "assetId",
        label: "Asset Tag",
        required: true,
        lookupTarget: "Asset",
        lookupField: "assetTag",
        lookupDisplayField: "assetTag",
        examples: ["LAP-001", "SRV-042"],
        description: "Asset covered by warranty",
      }),
      lookupField({
        name: "vendorId",
        label: "Vendor Code",
        required: false,
        lookupTarget: "Vendor",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DELL", "HP", "LENOVO"],
        description: "Warranty provider vendor",
      }),
      enumField({
        name: "coverageType",
        label: "Coverage Type",
        required: false,
        enum: [
          "STANDARD",
          "EXTENDED",
          "ENHANCED",
          "PREMIUM",
          "BASIC",
          "THIRD_PARTY",
          "MANUFACTURER",
          "DEPOT",
          "ONSITE",
          "NEXT_BUSINESS_DAY",
        ],
        description: "Type of warranty coverage",
      }),
      {
        name: "policyReference",
        label: "Policy Reference",
        type: "string",
        required: false,
        maxLength: 200,
        sanitization: [{ operation: "trim" }, { operation: "uppercase" }],
        examples: ["POL-12345", "WRT-2024-001"],
        description: "Warranty policy or contract reference number",
        autoMap: [
          "policy_reference",
          "policy_number",
          "contract_number",
          "reference",
        ],
      },
      dateField({
        name: "startDate",
        label: "Start Date",
        required: true,
        autoMap: ["start_date", "warranty_start", "begin_date"],
      }),
      dateField({
        name: "endDate",
        label: "End Date",
        required: true,
        autoMap: ["end_date", "warranty_end", "expiry_date"],
      }),
      currencyField({
        name: "cost",
        label: "Warranty Cost",
        required: false,
      }),
      currencyCodeField(),
      notesField({ name: "note", maxLength: 5000 }),
    ],
    businessRules: [
      {
        name: "endDateAfterStart",
        description: "End date must be after start date",
        validate: (row: Record<string, unknown>) => {
          if (row.startDate && row.endDate) {
            const start = new Date(String(row.startDate));
            const end = new Date(String(row.endDate));
            return end > start;
          }
          return true;
        },
        message: "End date must be after start date",
        severity: "error",
      },
    ],
    templateInstructions: `
**Important Notes:**
- Asset must exist in the system (use asset tag)
- Start Date and End Date are required
- End Date must be after Start Date
- Coverage Type options: STANDARD, EXTENDED, ENHANCED, PREMIUM, BASIC, THIRD_PARTY, MANUFACTURER, DEPOT, ONSITE, NEXT_BUSINESS_DAY
- Currency defaults to SAR if not specified
    `.trim(),
  },

  // ========================================
  // MAINTENANCE_SCHEDULE
  // ========================================
  MAINTENANCE_SCHEDULE: {
    key: "MAINTENANCE_SCHEDULE",
    name: "Maintenance Schedules",
    tableName: "MaintenanceSchedule",
    description: "Recurring maintenance schedules for assets",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.MAINTENANCE,
    permission: PERMISSIONS.MAINTENANCE_SCHEDULES_CREATE,
    viewPermission: PERMISSIONS.MAINTENANCE_SCHEDULES_VIEW,
    uniqueFields: [],
    requiredFields: ["assetId", "title", "scheduleType"],
    lookupFields: ["assetId", "assignedToId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateMaintenanceSchedulesAction,
    icon: "Calendar",
    color: "#3b82f6",
    fields: [
      lookupField({
        name: "assetId",
        label: "Asset Tag",
        required: true,
        lookupTarget: "Asset",
        lookupField: "assetTag",
        lookupDisplayField: "assetTag",
        examples: ["LAP-001", "SRV-042"],
        description: "Asset requiring maintenance",
      }),
      nameField({
        fieldName: "title",
        label: "Schedule Title",
        required: true,
        maxLength: 200,
        examples: [
          "Monthly Server Patching",
          "Quarterly Firewall Review",
          "Annual UPS Battery Replacement",
        ],
      }),
      descriptionField({ maxLength: 5000 }),
      enumField({
        name: "scheduleType",
        label: "Schedule Type",
        required: true,
        enum: ["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"],
        description: "Recurrence pattern",
      }),
      {
        name: "intervalValue",
        label: "Interval Value",
        type: "number",
        required: false,
        min: 1,
        max: 1000,
        examples: ["1", "2", "3", "7", "30"],
        description: "Number of periods for recurrence (e.g., every 2 weeks)",
        autoMap: ["interval_value", "interval", "frequency"],
      },
      dateField({
        name: "startDate",
        label: "Start Date",
        required: false,
        autoMap: ["start_date", "first_due_date", "begin_date"],
      }),
      dateField({
        name: "nextDueDate",
        label: "Next Due Date",
        required: false,
        autoMap: ["next_due_date", "due_date", "next_date"],
      }),
      enumField({
        name: "priority",
        label: "Priority",
        required: false,
        enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        defaultValue: "MEDIUM",
        description: "Maintenance priority level",
      }),
      {
        name: "estimatedDurationMinutes",
        label: "Estimated Duration (Minutes)",
        type: "number",
        required: false,
        min: 0,
        max: 43200,
        examples: ["30", "60", "120", "480"],
        description: "Expected time to complete (max 30 days)",
        autoMap: ["estimated_duration_minutes", "duration", "duration_minutes"],
      },
      lookupField({
        name: "assignedToId",
        label: "Assigned To Email",
        required: false,
        lookupTarget: "Person",
        lookupField: "email",
        lookupDisplayField: "email",
        examples: ["tech@barq.com", "admin@barq.com"],
        description: "Person responsible for the maintenance",
        autoMap: ["assigned_to", "assignee", "technician"],
      }),
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether schedule is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Asset must exist in the system (use asset tag)
- Schedule Type: WEEKLY, MONTHLY, QUARTERLY, YEARLY, CUSTOM
- Interval Value: Number of periods (e.g., 2 for "every 2 weeks")
- Priority: LOW, MEDIUM, HIGH, CRITICAL
- Estimated Duration in minutes (max 43200 = 30 days)
- Assigned To must be a valid user email if provided
    `.trim(),
  },

  // ========================================
  // MAINTENANCE_RECORD
  // ========================================
  MAINTENANCE_RECORD: {
    key: "MAINTENANCE_RECORD",
    name: "Maintenance Records",
    tableName: "MaintenanceRecord",
    description: "Maintenance work records and history",
    category: "ASSET_MANAGEMENT",
    featureFlag: FEATURE_FLAGS.MAINTENANCE,
    permission: PERMISSIONS.MAINTENANCE_RECORDS_CREATE,
    viewPermission: PERMISSIONS.MAINTENANCE_RECORDS_VIEW,
    uniqueFields: [],
    requiredFields: ["assetId", "title"],
    lookupFields: ["assetId", "maintenanceScheduleId", "performedById"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateMaintenanceRecordsAction,
    icon: "Wrench",
    color: "#f59e0b",
    fields: [
      lookupField({
        name: "assetId",
        label: "Asset Tag",
        required: true,
        lookupTarget: "Asset",
        lookupField: "assetTag",
        lookupDisplayField: "assetTag",
        examples: ["LAP-001", "SRV-042"],
        description: "Asset that was maintained",
      }),
      lookupField({
        name: "maintenanceScheduleId",
        label: "Schedule ID",
        required: false,
        lookupTarget: "MaintenanceSchedule",
        lookupField: "id",
        lookupDisplayField: "title",
        examples: [],
        description: "Associated maintenance schedule (if applicable)",
        autoMap: ["maintenance_schedule_id", "schedule_id", "schedule"],
      }),
      nameField({
        fieldName: "title",
        label: "Work Title",
        required: true,
        maxLength: 200,
        examples: ["Server Patching", "Disk Replacement", "Software Update"],
      }),
      descriptionField({ maxLength: 5000 }),
      dateField({
        name: "scheduledDate",
        label: "Scheduled Date",
        required: false,
        autoMap: ["scheduled_date", "planned_date", "due_date"],
      }),
      dateField({
        name: "completedDate",
        label: "Completed Date",
        required: false,
        autoMap: ["completed_date", "completion_date", "done_date"],
      }),
      lookupField({
        name: "performedById",
        label: "Performed By Email",
        required: false,
        lookupTarget: "Person",
        lookupField: "email",
        lookupDisplayField: "email",
        examples: ["tech@barq.com", "admin@barq.com"],
        description: "Person who performed the maintenance",
        autoMap: ["performed_by", "technician", "completed_by"],
      }),
      enumField({
        name: "status",
        label: "Status",
        required: false,
        enum: ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "OVERDUE"],
        defaultValue: "SCHEDULED",
        description: "Current status of maintenance",
      }),
      notesField({ maxLength: 10000 }),
      currencyField({
        name: "cost",
        label: "Maintenance Cost",
        required: false,
      }),
      currencyCodeField(),
      dateField({
        name: "nextMaintenanceDate",
        label: "Next Maintenance Date",
        required: false,
        autoMap: [
          "next_maintenance_date",
          "next_service_date",
          "follow_up_date",
        ],
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Asset must exist in the system (use asset tag)
- Status options: SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED, OVERDUE
- Performed By must be a valid user email if provided
- Currency defaults to SAR if not specified
    `.trim(),
  },

  // ========================================
  // STOCK_MOVEMENT
  // ========================================
  STOCK_MOVEMENT: {
    key: "STOCK_MOVEMENT",
    name: "Stock Movements",
    tableName: "StockMovement",
    description: "Inventory stock movements and transfers",
    category: "INVENTORY",
    featureFlag: FEATURE_FLAGS.INVENTORY,
    permission: PERMISSIONS.STOCK_MOVEMENTS_CREATE,
    viewPermission: PERMISSIONS.STOCK_MOVEMENTS_VIEW,
    uniqueFields: [],
    requiredFields: ["movementType", "performedById"],
    lookupFields: [
      "stockLocationFromId",
      "stockLocationToId",
      "assetId",
      "performedById",
    ],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateStockMovementsAction,
    icon: "PackagePlus",
    color: "#8b5cf6",
    fields: [
      enumField({
        name: "movementType",
        label: "Movement Type",
        required: true,
        enum: ["IN", "OUT", "TRANSFER", "ADJUSTMENT"],
        description: "Type of stock movement",
      }),
      lookupField({
        name: "stockLocationFromId",
        label: "From Stock Location Code",
        required: false,
        lookupTarget: "StockLocation",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["WH-01", "DC-MAIN"],
        description: "Source stock location (for OUT/TRANSFER)",
        autoMap: ["from_location", "source_location", "from"],
      }),
      lookupField({
        name: "stockLocationToId",
        label: "To Stock Location Code",
        required: false,
        lookupTarget: "StockLocation",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["WH-02", "STORE-RYD"],
        description: "Destination stock location (for IN/TRANSFER)",
        autoMap: ["to_location", "destination_location", "to"],
      }),
      lookupField({
        name: "assetId",
        label: "Asset Tag",
        required: false,
        lookupTarget: "Asset",
        lookupField: "assetTag",
        lookupDisplayField: "assetTag",
        examples: ["LAP-001", "SRV-042"],
        description: "Asset being moved (if applicable)",
      }),
      {
        name: "quantity",
        label: "Quantity",
        type: "number",
        required: false,
        min: 1,
        examples: ["1", "5", "10", "100"],
        description: "Number of items moved",
        autoMap: ["quantity", "qty", "count", "amount"],
      },
      {
        name: "reason",
        label: "Reason",
        type: "string",
        required: false,
        maxLength: 5000,
        sanitization: [{ operation: "trim" }],
        examples: [
          "New stock arrival",
          "Asset deployment",
          "Inventory correction",
        ],
        description: "Reason for the movement",
        autoMap: ["reason", "notes", "comments", "description"],
      },
      lookupField({
        name: "performedById",
        label: "Performed By Email",
        required: true,
        lookupTarget: "Person",
        lookupField: "email",
        lookupDisplayField: "email",
        examples: ["admin@barq.com", "warehouse@barq.com"],
        description: "Person who performed the movement",
        autoMap: ["performed_by", "created_by", "user"],
      }),
      dateField({
        name: "occurredAt",
        label: "Occurred At",
        required: false,
        autoMap: ["occurred_at", "movement_date", "date", "timestamp"],
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Movement Type: IN (receiving), OUT (issuing), TRANSFER (between locations), ADJUSTMENT (inventory correction)
- For IN: Provide To Stock Location
- For OUT: Provide From Stock Location
- For TRANSFER: Provide both From and To Stock Locations
- For ADJUSTMENT: Provide relevant location and reason
- Performed By must be a valid user email
    `.trim(),
  },
};
