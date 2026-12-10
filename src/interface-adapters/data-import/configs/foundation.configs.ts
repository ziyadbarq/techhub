import type { EntityConfig } from "@/lib/data-import/entity-config.types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import {
  bulkCreatePersonsAction,
  checkPersonDuplicatesAction,
  bulkUpsertPersonsAction,
} from "@/interface-adapters/controllers/person.controller";
import {
  bulkCreateOrganizationUnitsAction,
  checkOrganizationUnitDuplicatesAction,
  bulkUpsertOrganizationUnitsAction,
} from "@/interface-adapters/controllers/organization-unit.controller";
import {
  bulkCreateLocationsAction,
  checkLocationDuplicatesAction,
  bulkUpsertLocationsAction,
} from "@/interface-adapters/controllers/location.controller";
import {
  bulkCreateVendorsAction,
  checkVendorDuplicatesAction,
  bulkUpsertVendorsAction,
} from "@/interface-adapters/controllers/vendor.controller";
import { bulkCreateRolesAction } from "@/interface-adapters/controllers/role.controller";
import { bulkCreateLifecycleStatesAction } from "@/interface-adapters/controllers/lifecycle-state.controller";
import { bulkCreateFieldDefinitionsAction } from "@/interface-adapters/controllers/field-definition.controller";
import { bulkCreateExchangeRatesAction } from "@/interface-adapters/controllers/exchange-rate.controller";
import {
  lookupField,
  nameField,
  pastDateField,
  currencyCodeField,
  emailField,
  phoneField,
  notesField,
  booleanField,
  codeField,
  descriptionField,
  addressField,
  cityField,
  countryField,
  urlField,
  enumField,
  STANDARD_SANITIZATION,
} from "@/lib/data-import/field-builders";
import {
  OrganizationUnitType,
  VendorType,
  LocationType,
} from "@/core/domain/value-objects/foundation-enums";

export const FOUNDATION_ENTITY_CONFIGS: Record<string, EntityConfig> = {
  // ========================================
  // PERSON
  // ========================================
  PERSON: {
    key: "PERSON",
    name: "Persons",
    tableName: "Person",
    description: "Employees and contacts",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permission: PERMISSIONS.PERSONS_CREATE,
    viewPermission: PERMISSIONS.PERSONS_VIEW,
    uniqueFields: ["email", "employeeId"],
    requiredFields: [
      "firstName",
      "lastName",
      "email",
      "organizationUnitId",
      "primaryRoleId",
    ],
    lookupFields: [
      "organizationUnitId",
      "primaryRoleId",
      "managerId",
      "locationId",
    ],
    maxBatchSize: 200,
    bulkCreateAction: bulkCreatePersonsAction,
    checkDuplicatesAction: checkPersonDuplicatesAction,
    bulkUpsertAction: bulkUpsertPersonsAction,
    icon: "Users",
    color: "#8b5cf6",
    fields: [
      // Basic info
      nameField({
        fieldName: "firstName",
        label: "First Name",
        required: true,
        examples: ["Kareem", "Nawaf"],
      }),
      nameField({
        fieldName: "lastName",
        label: "Last Name",
        required: true,
        examples: ["Shah", "Alotabi"],
      }),
      emailField({
        required: true,
        unique: true,
        domain: "barq.com",
      }),
      {
        name: "employeeId",
        label: "Employee ID",
        type: "string",
        required: false,
        unique: true,
        maxLength: 50,
        sanitization: STANDARD_SANITIZATION.CODE,
        examples: ["EMP-101", "EMP-102"],
        description: "Unique employee identifier",
        autoMap: ["employee_id", "employeeId", "emp_id", "badge_number"],
      },
      phoneField({
        required: false,
        countryCode: "+966",
      }),
      // Work info
      {
        name: "jobTitle",
        label: "Job Title",
        type: "string",
        required: false,
        maxLength: 200,
        sanitization: STANDARD_SANITIZATION.TEXT,
        examples: ["Security Analyst", "Field Engineer"],
        description: "Person's job title",
        autoMap: ["job_title", "title", "position", "role"],
      },
      {
        name: "department",
        label: "Department",
        type: "string",
        required: false,
        maxLength: 200,
        sanitization: STANDARD_SANITIZATION.TEXT,
        examples: ["Technology", "Operations"],
        description: "Department name",
        autoMap: ["department", "dept", "division"],
      },
      // Organizational linkages
      lookupField({
        name: "organizationUnitId",
        label: "Organization Unit Code",
        required: true,
        lookupTarget: "OrganizationUnit",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["SEC", "OPS"],
        description: "Organization unit code",
        autoMap: ["org_unit", "organization_unit", "ou", "organizationUnit"],
      }),
      {
        name: "managerId",
        label: "Manager Email",
        type: "lookup",
        required: false,
        lookupTarget: "Person",
        lookupField: "email",
        lookupDisplayField: "email",
        sanitization: STANDARD_SANITIZATION.EMAIL,
        examples: ["kareem.shah@barq.com"],
        description: "Manager's email address",
        autoMap: ["manager", "manager_email", "reports_to"],
      },
      lookupField({
        name: "primaryRoleId",
        label: "Primary Role Code",
        required: true,
        lookupTarget: "Role",
        lookupField: "name",
        lookupDisplayField: "displayName",
        examples: ["viewer", "asset-officer", "cmdb-manager"],
        description: "Role code assigned to person",
        autoMap: ["role", "role_code", "primary_role", "primaryRole"],
      }),
      lookupField({
        name: "locationId",
        label: "Location Code",
        required: false,
        lookupTarget: "Location",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["RYD-HQ", "JED-01"],
        description: "Primary location code",
        autoMap: ["location", "location_code", "office", "site"],
      }),
      // Employment details
      pastDateField({
        name: "hireDate",
        label: "Hire Date",
        autoMap: ["hire_date", "start_date", "join_date", "employment_start"],
      }),
      booleanField({
        name: "isActive",
        label: "Active Status",
        defaultValue: true,
        description: "Whether person is currently active",
      }),
    ],
    businessRules: [
      {
        name: "emailDomain",
        description: "Email must be from company domain",
        validate: (row: Record<string, unknown>) => {
          if (row.email) {
            // This is just a validation example - adjust for your organization
            return String(row.email).endsWith("@barq.com");
          }
          return true;
        },
        message: "Email must be from @barq.com domain",
        severity: "warning",
      },
    ],
    templateInstructions: `
**Important Notes:**
- Email and Employee ID must be unique
- Email must be from @barq.com domain
- Phone numbers should include country code
- Manager must exist in the system (use manager's email)
- All lookup codes must match existing records
- Dates should be in YYYY-MM-DD format
    `.trim(),
  },

  // ========================================
  // VENDOR
  // ========================================
  VENDOR: {
    key: "VENDOR",
    name: "Vendors",
    tableName: "Vendor",
    description: "Suppliers and service providers",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permission: PERMISSIONS.VENDORS_CREATE,
    viewPermission: PERMISSIONS.VENDORS_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name", "vendorType"],
    lookupFields: [],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateVendorsAction,
    checkDuplicatesAction: checkVendorDuplicatesAction,
    bulkUpsertAction: bulkUpsertVendorsAction,
    icon: "Building2",
    color: "#10b981",
    fields: [
      codeField({
        entityName: "Vendor",
        examples: ["DELL", "HP", "LENOVO", "CISCO"],
      }),
      nameField({
        fieldName: "name",
        label: "Vendor Name",
        required: true,
        examples: ["Dell Technologies", "HP Inc.", "Cisco Systems"],
      }),
      nameField({
        fieldName: "legalName",
        label: "Legal Name",
        required: false,
        examples: ["Dell Technologies Inc.", "HP Inc."],
      }),
      descriptionField({ maxLength: 1000 }),
      enumField({
        name: "vendorType",
        label: "Vendor Type",
        required: true,
        enum: Object.values(VendorType),
        description: "Type of vendor",
      }),
      urlField({
        name: "website",
        label: "Website",
        required: false,
      }),
      emailField({
        required: false,
        unique: false,
      }),
      phoneField({
        required: false,
        countryCode: "+966",
      }),
      addressField({ maxLength: 500 }),
      cityField(),
      {
        name: "state",
        label: "State/Province",
        type: "string",
        required: false,
        maxLength: 100,
        sanitization: STANDARD_SANITIZATION.TEXT,
        examples: ["Riyadh Province", "Eastern Province"],
        description: "State or province",
        autoMap: ["state", "province", "region"],
      },
      countryField({ defaultValue: "Saudi Arabia" }),
      {
        name: "postalCode",
        label: "Postal Code",
        type: "string",
        required: false,
        maxLength: 20,
        sanitization: [{ operation: "trim" }],
        examples: ["12345", "11564"],
        description: "Postal or ZIP code",
        autoMap: ["postal_code", "zip", "zip_code", "postcode"],
      },
      {
        name: "taxId",
        label: "Tax ID",
        type: "string",
        required: false,
        maxLength: 100,
        sanitization: [{ operation: "trim" }, { operation: "uppercase" }],
        examples: ["123456789", "VAT-12345"],
        description: "Tax identification number",
        autoMap: ["tax_id", "vat_number", "tax_registration"],
      },
      booleanField({
        name: "isPreferred",
        label: "Preferred Vendor",
        defaultValue: false,
        description: "Whether this is a preferred vendor",
      }),
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether vendor is currently active",
      }),
      notesField({ maxLength: 2000 }),
    ],
    templateInstructions: `
**Important Notes:**
- Vendor Code must be unique (auto-generated if not provided)
- Vendor Type is required: MANUFACTURER, RESELLER, SERVICE_PROVIDER, DISTRIBUTOR, CONSULTANT, OTHER
- Email and website should be valid formats
- Phone numbers should include country code
    `.trim(),
  },

  // ========================================
  // LOCATION
  // ========================================
  LOCATION: {
    key: "LOCATION",
    name: "Locations",
    tableName: "Location",
    description: "Physical locations and sites",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permission: PERMISSIONS.LOCATIONS_CREATE,
    viewPermission: PERMISSIONS.LOCATIONS_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name", "locationType"],
    lookupFields: ["parentId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateLocationsAction,
    checkDuplicatesAction: checkLocationDuplicatesAction,
    bulkUpsertAction: bulkUpsertLocationsAction,
    icon: "MapPin",
    color: "#f59e0b",
    fields: [
      codeField({
        entityName: "Location",
        examples: ["RYD-HQ", "JED-01", "DMM-DC"],
      }),
      nameField({
        fieldName: "name",
        label: "Location Name",
        required: true,
        examples: [
          "Riyadh Headquarters",
          "Jeddah Office",
          "Dammam Data Center",
        ],
      }),
      descriptionField({ maxLength: 1000 }),
      enumField({
        name: "locationType",
        label: "Location Type",
        required: true,
        enum: Object.values(LocationType),
        description: "Type of location",
      }),
      lookupField({
        name: "parentId",
        label: "Parent Location Code",
        required: false,
        lookupTarget: "Location",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["RYD-HQ", "JED-01"],
        description: "Parent location in hierarchy",
        autoMap: ["parent", "parent_location", "parent_code"],
      }),
      addressField({ maxLength: 500 }),
      cityField(),
      {
        name: "state",
        label: "State/Province",
        type: "string",
        required: false,
        maxLength: 100,
        sanitization: STANDARD_SANITIZATION.TEXT,
        examples: ["Riyadh Province", "Makkah Province"],
        description: "State or province",
        autoMap: ["state", "province", "region"],
      },
      countryField({ defaultValue: "Saudi Arabia" }),
      {
        name: "postalCode",
        label: "Postal Code",
        type: "string",
        required: false,
        maxLength: 20,
        sanitization: [{ operation: "trim" }],
        examples: ["12345", "11564"],
        description: "Postal or ZIP code",
        autoMap: ["postal_code", "zip", "zip_code", "postcode"],
      },
      {
        name: "latitude",
        label: "Latitude",
        type: "number",
        required: false,
        min: -90,
        max: 90,
        examples: ["24.7136", "21.4858"],
        description: "GPS latitude coordinate",
        autoMap: ["latitude", "lat", "gps_lat"],
      },
      {
        name: "longitude",
        label: "Longitude",
        type: "number",
        required: false,
        min: -180,
        max: 180,
        examples: ["46.6753", "39.1925"],
        description: "GPS longitude coordinate",
        autoMap: ["longitude", "long", "lon", "gps_long"],
      },
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether location is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Location Code must be unique (auto-generated if not provided)
- Location Type is required: COUNTRY, CITY, CAMPUS, BUILDING, FLOOR, ROOM, OFFICE, DATACENTER, WAREHOUSE, STORAGE_UNIT, REMOTE
- Parent Location must exist in the system (use parent's code)
- Latitude must be between -90 and 90
- Longitude must be between -180 and 180
    `.trim(),
  },

  // ========================================
  // ORGANIZATION_UNIT
  // ========================================
  ORGANIZATION_UNIT: {
    key: "ORGANIZATION_UNIT",
    name: "Organization Units",
    tableName: "OrganizationUnit",
    description: "Organizational hierarchy and departments",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permission: PERMISSIONS.ORGANIZATION_UNITS_CREATE,
    viewPermission: PERMISSIONS.ORGANIZATION_UNITS_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name", "unitType"],
    lookupFields: ["parentId", "managerId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateOrganizationUnitsAction,
    checkDuplicatesAction: checkOrganizationUnitDuplicatesAction,
    bulkUpsertAction: bulkUpsertOrganizationUnitsAction,
    icon: "Building",
    color: "#8b5cf6",
    fields: [
      codeField({
        entityName: "Organization Unit",
        examples: ["IT-OPS", "ENG-DEV", "FIN-ACC"],
      }),
      nameField({
        fieldName: "name",
        label: "Unit Name",
        required: true,
        examples: [
          "IT Operations",
          "Engineering Development",
          "Finance Accounting",
        ],
      }),
      descriptionField({ maxLength: 1000 }),
      enumField({
        name: "unitType",
        label: "Unit Type",
        required: true,
        enum: Object.values(OrganizationUnitType),
        description: "Type of organizational unit",
      }),
      {
        name: "level",
        label: "Hierarchy Level",
        type: "number",
        required: false,
        min: 0,
        defaultValue: 0,
        examples: ["0", "1", "2"],
        description: "Level in organizational hierarchy (0 = top)",
        autoMap: ["level", "hierarchy_level", "org_level"],
      },
      lookupField({
        name: "parentId",
        label: "Parent Unit Code",
        required: false,
        lookupTarget: "OrganizationUnit",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["IT", "ENG"],
        description: "Parent organizational unit code",
        autoMap: ["parent", "parent_unit", "parent_code"],
      }),
      lookupField({
        name: "managerId",
        label: "Manager Email",
        required: false,
        lookupTarget: "Person",
        lookupField: "email",
        lookupDisplayField: "email",
        examples: ["manager@barq.com"],
        description: "Unit manager's email address",
        autoMap: ["manager", "manager_email", "head"],
      }),
      {
        name: "costCenter",
        label: "Cost Center",
        type: "string",
        required: false,
        maxLength: 50,
        sanitization: [{ operation: "trim" }, { operation: "uppercase" }],
        examples: ["CC-1001", "IT-OPS-2024"],
        description: "Cost center code for accounting",
        autoMap: ["cost_center", "cc", "cost_centre"],
      },
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether unit is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Unit Code must be unique (auto-generated if not provided)
- Unit Type is required: COMPANY, BUSINESS_UNIT, DEPARTMENT, DIVISION, TEAM, OTHER
- Parent Unit must exist in the system (use parent's code)
- Manager must exist in the system (use manager's email)
    `.trim(),
  },

  // ========================================
  // ROLE
  // ========================================
  ROLE: {
    key: "ROLE",
    name: "Roles",
    tableName: "Role",
    description: "System roles for RBAC",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.RBAC,
    permission: PERMISSIONS.ROLES_CREATE,
    viewPermission: PERMISSIONS.ROLES_VIEW,
    uniqueFields: ["name"],
    requiredFields: ["name", "displayName"],
    lookupFields: [],
    maxBatchSize: 50,
    bulkCreateAction: bulkCreateRolesAction,
    icon: "Shield",
    color: "#8b5cf6",
    fields: [
      {
        name: "name",
        label: "Role Name",
        type: "string",
        required: true,
        unique: true,
        maxLength: 100,
        pattern: /^[a-z0-9-]+$/,
        sanitization: [
          { operation: "trim" },
          { operation: "lowercase" },
          { operation: "normalizeWhitespace" },
        ],
        examples: ["asset-manager", "it-administrator", "viewer"],
        description:
          "System role name (lowercase alphanumeric with hyphens only)",
        autoMap: ["name", "role_name", "role"],
      },
      nameField({
        fieldName: "displayName",
        label: "Display Name",
        required: true,
        maxLength: 200,
        examples: ["Asset Manager", "IT Administrator", "Viewer"],
      }),
      descriptionField({ maxLength: 1000 }),
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether role is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Role Name must be unique and lowercase alphanumeric with hyphens only (e.g., asset-manager)
- Display Name is the human-readable name shown in UI
- System roles (like system-administrator, viewer) cannot be created via import
    `.trim(),
  },

  // ========================================
  // LIFECYCLE_STATE
  // ========================================
  LIFECYCLE_STATE: {
    key: "LIFECYCLE_STATE",
    name: "Lifecycle States",
    tableName: "LifecycleState",
    description: "States in lifecycle workflows",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permission: PERMISSIONS.LIFECYCLE_STATES_CREATE,
    viewPermission: PERMISSIONS.LIFECYCLE_STATES_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name", "modelId", "stateType"],
    lookupFields: ["modelId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateLifecycleStatesAction,
    icon: "GitBranch",
    color: "#10b981",
    fields: [
      codeField({
        entityName: "Lifecycle State",
        examples: ["ACTIVE", "DECOMMISSIONED", "IN_STORAGE"],
      }),
      nameField({
        fieldName: "name",
        label: "State Name",
        required: true,
        maxLength: 100,
        examples: ["Active", "In Storage", "Decommissioned"],
      }),
      descriptionField({ maxLength: 500 }),
      lookupField({
        name: "modelId",
        label: "Lifecycle Model Code",
        required: true,
        lookupTarget: "LifecycleModel",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["ASSET-STANDARD", "SOFTWARE-STD"],
        description: "Lifecycle model this state belongs to",
      }),
      enumField({
        name: "stateType",
        label: "State Type",
        required: true,
        enum: ["INITIAL", "ACTIVE", "INACTIVE", "TERMINAL", "TRANSITION"],
        description: "Type of state in workflow",
      }),
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether state is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- State Code must be unique within the lifecycle model
- Lifecycle Model must exist in the system
- State Type: INITIAL (starting state), ACTIVE (normal operation), INACTIVE (paused), TERMINAL (end state), TRANSITION (temporary)
    `.trim(),
  },

  // ========================================
  // FIELD_DEFINITION
  // ========================================
  FIELD_DEFINITION: {
    key: "FIELD_DEFINITION",
    name: "Field Definitions",
    tableName: "FieldDefinition",
    description: "Custom field definitions for entities",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FOUNDATION,
    permission: PERMISSIONS.FIELD_DEFINITIONS_CREATE,
    viewPermission: PERMISSIONS.FIELD_DEFINITIONS_VIEW,
    uniqueFields: ["name", "entityType"],
    requiredFields: ["name", "label", "dataType", "entityType"],
    lookupFields: [],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateFieldDefinitionsAction,
    icon: "DatabaseZap",
    color: "#f59e0b",
    fields: [
      nameField({
        fieldName: "name",
        label: "Field Name",
        required: true,
        maxLength: 100,
        examples: ["customField1", "departmentCode", "projectId"],
      }),
      nameField({
        fieldName: "label",
        label: "Field Label",
        required: true,
        maxLength: 200,
        examples: ["Custom Field 1", "Department Code", "Project ID"],
      }),
      descriptionField({ maxLength: 1000 }),
      enumField({
        name: "dataType",
        label: "Data Type",
        required: true,
        enum: [
          "STRING",
          "TEXT",
          "INTEGER",
          "DECIMAL",
          "BOOLEAN",
          "DATE",
          "DATETIME",
          "ENUM",
          "JSON",
          "CI_REFERENCE",
          "PERSON_REFERENCE",
          "ORG_UNIT_REFERENCE",
          "LOCATION_REFERENCE",
        ],
        description: "Data type of the field",
      }),
      {
        name: "entityType",
        label: "Entity Type",
        type: "string",
        required: true,
        maxLength: 100,
        sanitization: [
          { operation: "trim" },
          { operation: "uppercase" },
          { operation: "normalizeWhitespace" },
        ],
        examples: ["ASSET", "CI", "PERSON", "CONTRACT"],
        description: "Which entity this field applies to",
        autoMap: ["entity_type", "entity", "applies_to"],
      },
      booleanField({
        name: "isRequired",
        label: "Required",
        defaultValue: false,
        description: "Whether field is required",
      }),
      booleanField({
        name: "isUnique",
        label: "Unique",
        defaultValue: false,
        description: "Whether field values must be unique",
      }),
      {
        name: "displayOrder",
        label: "Display Order",
        type: "number",
        required: false,
        min: 0,
        defaultValue: 0,
        examples: ["0", "1", "10"],
        description: "Order in which field appears in UI",
        autoMap: ["display_order", "order", "position"],
      },
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether field is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Field Name + Entity Type combination must be unique
- Data Type options: STRING, TEXT, INTEGER, DECIMAL, BOOLEAN, DATE, DATETIME, ENUM, JSON, CI_REFERENCE, PERSON_REFERENCE, ORG_UNIT_REFERENCE, LOCATION_REFERENCE
- Entity Type must be a valid entity in the system (e.g., ASSET, CI, PERSON)
    `.trim(),
  },

  // ========================================
  // EXCHANGE_RATE
  // ========================================
  EXCHANGE_RATE: {
    key: "EXCHANGE_RATE",
    name: "Exchange Rates",
    tableName: "ExchangeRate",
    description: "Currency exchange rates to SAR",
    category: "FOUNDATION",
    featureFlag: FEATURE_FLAGS.FX_RATES,
    permission: PERMISSIONS.FX_RATES_CREATE,
    viewPermission: PERMISSIONS.FX_RATES_VIEW,
    uniqueFields: ["currency"],
    requiredFields: ["currency", "rateToSAR"],
    lookupFields: [],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateExchangeRatesAction,
    icon: "DollarSign",
    color: "#10b981",
    fields: [
      {
        ...currencyCodeField(),
        required: true,
      },
      {
        name: "rateToSAR",
        label: "Rate to SAR",
        type: "number",
        required: true,
        min: 0.000001,
        max: 999999,
        sanitization: [],
        examples: ["3.75", "0.27", "1.00"],
        description:
          "Exchange rate from this currency to SAR (max 6 decimal places)",
        autoMap: ["rate_to_sar", "rate", "exchange_rate", "sar_rate"],
        validations: [
          {
            type: "custom",
            message: "Exchange rate cannot have more than 6 decimal places",
          },
        ],
      },
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Whether exchange rate is currently active",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Currency must be a valid 3-letter ISO code (USD, EUR, GBP, etc.)
- Rate to SAR must be a positive number with maximum 6 decimal places
- SAR to SAR rate is always 1.00 and managed by the system
    `.trim(),
  },
};
