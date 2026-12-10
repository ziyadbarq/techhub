import type { EntityConfig } from "@/lib/data-import/entity-config.types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { bulkCreateContractsAction } from "@/interface-adapters/controllers/contract.controller";
import { bulkCreateServicesAction } from "@/interface-adapters/controllers/service.controller";
import { bulkCreateContractTypesAction } from "@/interface-adapters/controllers/contract-type.controller";
import { bulkCreateContractLinkedObjectsAction } from "@/interface-adapters/controllers/contract-linked-object.controller";
import {
  lookupField,
  nameField,
  dateField,
  currencyField,
  currencyCodeField,
  notesField,
  booleanField,
  codeField,
  descriptionField,
  urlField,
  enumField,
} from "@/lib/data-import/field-builders";

export const CONTRACTS_SERVICES_ENTITY_CONFIGS: Record<string, EntityConfig> = {
  // ========================================
  // CONTRACT
  // ========================================
  CONTRACT: {
    key: "CONTRACT",
    name: "Contracts",
    tableName: "Contract",
    description: "Vendor contracts and agreements",
    category: "CONTRACTS",
    featureFlag: FEATURE_FLAGS.CONTRACTS,
    permission: PERMISSIONS.CONTRACTS_CREATE,
    viewPermission: PERMISSIONS.CONTRACTS_VIEW,
    uniqueFields: ["contractNumber"],
    requiredFields: ["name", "contractTypeId", "vendorId", "startDate"],
    lookupFields: ["contractTypeId", "vendorId"],
    maxBatchSize: 50,
    bulkCreateAction: bulkCreateContractsAction,
    icon: "FileText",
    color: "#10b981",
    fields: [
      nameField({
        fieldName: "name",
        label: "Contract Name",
        required: true,
        examples: [
          "Dell Hardware Support Agreement",
          "Microsoft Enterprise License",
        ],
      }),
      {
        name: "contractNumber",
        label: "Contract Number",
        type: "string",
        required: false,
        unique: true,
        maxLength: 100,
        sanitization: [{ operation: "trim" }, { operation: "uppercase" }],
        examples: ["CNT-2024-001", "AGMT-12345"],
        description: "Unique contract reference number",
        autoMap: ["contract_number", "contract_id", "reference", "number"],
      },
      lookupField({
        name: "contractTypeId",
        label: "Contract Type Name",
        required: true,
        lookupTarget: "ContractType",
        lookupField: "name",
        lookupDisplayField: "name",
        examples: ["Support Agreement", "Software License"],
        description: "Type of contract",
      }),
      lookupField({
        name: "vendorId",
        label: "Vendor Code",
        required: true,
        lookupTarget: "Vendor",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DELL", "MSFT", "IBM"],
        description: "Vendor/supplier for this contract",
      }),
      dateField({
        name: "startDate",
        label: "Start Date",
        required: true,
        autoMap: ["start_date", "effective_date", "begin_date"],
      }),
      dateField({
        name: "endDate",
        label: "End Date",
        required: false,
        autoMap: ["end_date", "expiry_date", "termination_date"],
      }),
      currencyField({
        name: "totalValue",
        label: "Contract Value",
        required: false,
      }),
      currencyCodeField(),
      booleanField({
        name: "autoRenew",
        label: "Auto-Renew",
        defaultValue: false,
        description: "Whether contract auto-renews",
      }),
      notesField({ name: "note", maxLength: 2000 }),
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
- Contract Number must be unique if provided
- Contract Type and Vendor must exist in the system
- Start Date is required; End Date is optional
- If both dates provided, End Date must be after Start Date
- Currency defaults to SAR if not specified
    `.trim(),
  },

  // ========================================
  // SERVICE
  // ========================================
  SERVICE: {
    key: "SERVICE",
    name: "Services",
    tableName: "Service",
    description: "IT services and applications",
    category: "SERVICES",
    featureFlag: FEATURE_FLAGS.SERVICES,
    permission: PERMISSIONS.SERVICES_CREATE,
    viewPermission: PERMISSIONS.SERVICES_VIEW,
    uniqueFields: ["name"],
    requiredFields: ["name", "serviceType"],
    lookupFields: ["vendorId", "businessProcessId"],
    maxBatchSize: 50,
    bulkCreateAction: bulkCreateServicesAction,
    icon: "Cloud",
    color: "#06b6d4",
    fields: [
      nameField({
        fieldName: "name",
        label: "Service Name",
        required: true,
        maxLength: 200,
        examples: [
          "Customer Relationship Management",
          "Employee Portal",
          "Payment Gateway",
        ],
      }),
      enumField({
        name: "serviceType",
        label: "Service Type",
        required: true,
        enum: [
          "BUSINESS_APPLICATION",
          "INFRASTRUCTURE",
          "PLATFORM",
          "DATA_SERVICE",
          "OTHER",
        ],
        description: "Type of service",
      }),
      descriptionField({ maxLength: 2000 }),
      {
        name: "businessPurpose",
        label: "Business Purpose",
        type: "string",
        required: false,
        maxLength: 1000,
        sanitization: [{ operation: "trim" }],
        examples: ["Manages customer relationships and sales pipeline"],
        description: "Business purpose and value",
        autoMap: ["business_purpose", "purpose", "business_value"],
      },
      urlField({
        name: "gitlabRepoUrl",
        label: "GitLab Repository URL",
        required: false,
      }),
      enumField({
        name: "dataConfidentiality",
        label: "Data Confidentiality",
        required: false,
        enum: ["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"],
        defaultValue: "INTERNAL",
        description: "Data classification level",
      }),
      enumField({
        name: "businessImpactLevel",
        label: "Business Impact",
        required: false,
        enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        defaultValue: "MEDIUM",
        description: "Business impact if unavailable",
      }),
      enumField({
        name: "criticality",
        label: "Criticality",
        required: false,
        enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        defaultValue: "MEDIUM",
        description: "Service criticality level",
      }),
      booleanField({
        name: "isEssentialService",
        label: "Essential Service",
        defaultValue: false,
        description: "Whether this is an essential service",
      }),
      dateField({
        name: "deploymentDate",
        label: "Deployment Date",
        required: false,
        autoMap: ["deployment_date", "go_live_date", "launch_date"],
      }),
      enumField({
        name: "currentStatus",
        label: "Status",
        required: false,
        enum: [
          "DEVELOPMENT",
          "TESTING",
          "PRODUCTION",
          "RETIRED",
          "DECOMMISSIONED",
        ],
        defaultValue: "PRODUCTION",
        description: "Current service status",
      }),
      lookupField({
        name: "vendorId",
        label: "Vendor Code",
        required: false,
        lookupTarget: "Vendor",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["MSFT", "AWS", "ORACLE"],
        description: "Service vendor/provider",
      }),
      lookupField({
        name: "businessProcessId",
        label: "Business Process Name",
        required: false,
        lookupTarget: "BusinessProcess",
        lookupField: "name",
        lookupDisplayField: "name",
        examples: ["Order to Cash", "Procure to Pay"],
        description: "Supported business process",
        autoMap: ["business_process", "process", "process_name"],
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Service Name must be unique
- Service Type is required: BUSINESS_APPLICATION, INFRASTRUCTURE, PLATFORM, DATA_SERVICE, OTHER
- Data Confidentiality: PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED
- Business Impact: LOW, MEDIUM, HIGH, CRITICAL
- Status: DEVELOPMENT, TESTING, PRODUCTION, RETIRED, DECOMMISSIONED
- Vendor and Business Process must exist if provided
    `.trim(),
  },

  // ========================================
  // CONTRACT_TYPE
  // ========================================
  CONTRACT_TYPE: {
    key: "CONTRACT_TYPE",
    name: "Contract Types",
    tableName: "ContractType",
    description: "Types of contracts",
    category: "CONTRACTS",
    featureFlag: FEATURE_FLAGS.CONTRACTS,
    permission: PERMISSIONS.CONTRACT_TYPES_CREATE,
    viewPermission: PERMISSIONS.CONTRACT_TYPES_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name"],
    lookupFields: [],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateContractTypesAction,
    icon: "FileText",
    color: "#3b82f6",
    fields: [
      nameField({
        fieldName: "name",
        label: "Name",
        maxLength: 100,
        examples: ["Software License", "Support Agreement", "Lease Agreement"],
      }),
      codeField({
        entityName: "Contract Type",
        examples: ["SW-LICENSE", "SUPPORT", "LEASE"],
      }),
      descriptionField({ maxLength: 500 }),
      booleanField({
        name: "isActive",
        label: "Active",
        defaultValue: true,
        description: "Is contract type currently active?",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Code is auto-generated from name if not provided
- Examples: Software License, Support Agreement, Maintenance Contract, Lease Agreement
    `.trim(),
  },

  // ========================================
  // CONTRACT_LINKED_OBJECT
  // ========================================
  CONTRACT_LINKED_OBJECT: {
    key: "CONTRACT_LINKED_OBJECT",
    name: "Contract Linked Objects",
    tableName: "ContractLinkedObject",
    description: "Objects linked to contracts",
    category: "CONTRACTS",
    featureFlag: FEATURE_FLAGS.CONTRACTS,
    permission: PERMISSIONS.CONTRACT_LINKED_OBJECTS_CREATE,
    viewPermission: PERMISSIONS.CONTRACT_LINKED_OBJECTS_VIEW,
    uniqueFields: [],
    requiredFields: ["contractId", "targetType", "targetId"],
    lookupFields: ["contractId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateContractLinkedObjectsAction,
    icon: "Link",
    color: "#10b981",
    fields: [
      lookupField({
        name: "contractId",
        label: "Contract Reference",
        required: true,
        lookupTarget: "Contract",
        lookupField: "referenceNumber",
        lookupDisplayField: "title",
        examples: ["CONT-2024-001", "SW-LIC-123"],
        description: "Contract to link to",
      }),
      enumField({
        name: "targetType",
        label: "Target Type",
        required: true,
        enum: ["CONFIGURATION_ITEM", "ASSET", "LICENSE_ENTITLEMENT"],
        description: "Type of linked object",
      }),
      {
        name: "targetId",
        label: "Target ID",
        type: "string",
        required: true,
        examples: [
          "12345678-1234-1234-1234-123456789012",
          "ci-uuid",
          "asset-uuid",
        ],
        description:
          "UUID of the target object (CI, Asset, or License Entitlement)",
        autoMap: ["target_id", "object_id", "linked_id"],
      },
      notesField({ maxLength: 2000 }),
    ],
    templateInstructions: `
**Important Notes:**
- Contract must exist in system
- Target Type: CONFIGURATION_ITEM, ASSET, or LICENSE_ENTITLEMENT
- Target ID must be a valid UUID of the target object
- Links contracts to CIs, Assets, or License Entitlements
    `.trim(),
  },
};
