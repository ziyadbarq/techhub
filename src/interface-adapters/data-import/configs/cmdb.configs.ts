import type { EntityConfig } from "@/lib/data-import/entity-config.types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { bulkCreateConfigurationItemsAction } from "@/interface-adapters/controllers/configuration-item.controller";
import { bulkCreateCIRelationshipsAction } from "@/interface-adapters/controllers/ci-relationship.controller";
import { bulkCreateRelationshipTypesAction } from "@/interface-adapters/controllers/relationship-type.controller";
import { bulkCreateCIClassesAction } from "@/interface-adapters/controllers/ci-class.controller";
import { bulkCreateCIClassFieldsAction } from "@/interface-adapters/controllers/ci-class-field.controller";
import { bulkCreateRelationshipTypeScopesAction } from "@/interface-adapters/controllers/relationship-type-scope.controller";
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

export const CMDB_ENTITY_CONFIGS: Record<string, EntityConfig> = {
  // ========================================
  // CONFIGURATION_ITEM
  // ========================================
  CONFIGURATION_ITEM: {
    key: "CONFIGURATION_ITEM",
    name: "Configuration Items",
    tableName: "ConfigurationItem",
    description: "CMDB configuration items",
    category: "CMDB",
    featureFlag: FEATURE_FLAGS.CMDB,
    permission: PERMISSIONS.CONFIGURATION_ITEMS_CREATE,
    viewPermission: PERMISSIONS.CONFIGURATION_ITEMS_VIEW,
    uniqueFields: ["ciKey"],
    requiredFields: ["name", "ciClassId"],
    lookupFields: [
      "ciClassId",
      "lifecycleStateId",
      "primaryOwnerPersonId",
      "primaryOwnerOrgUnitId",
      "locationId",
      "linkedAssetId",
    ],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateConfigurationItemsAction,
    icon: "Server",
    color: "#8b5cf6",
    fields: [
      nameField({
        fieldName: "name",
        label: "CI Name",
        required: true,
        examples: ["Production Database Server", "CRM Application"],
      }),
      {
        name: "ciKey",
        label: "CI Key",
        type: "string",
        required: false,
        unique: true,
        maxLength: 100,
        pattern: /^[a-zA-Z0-9._-]+$/,
        sanitization: [{ operation: "trim" }, { operation: "lowercase" }],
        examples: ["prod.db.primary", "app.crm.main"],
        description: "Unique CI identifier key",
        autoMap: ["ci_key", "key", "identifier"],
      },
      lookupField({
        name: "ciClassId",
        label: "CI Class Name",
        required: true,
        lookupTarget: "CIClass",
        lookupField: "name",
        lookupDisplayField: "name",
        examples: ["Database", "Application", "Server"],
        description: "CI class/type",
      }),
      descriptionField({ maxLength: 2000 }),
      enumField({
        name: "criticality",
        label: "Criticality",
        required: false,
        enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        description: "Business criticality level",
      }),
      enumField({
        name: "environment",
        label: "Environment",
        required: false,
        enum: ["PROD", "UAT", "DEV", "DR", "TEST", "OTHER"],
        description: "Deployment environment",
      }),
      lookupField({
        name: "lifecycleStateId",
        label: "Lifecycle State Code",
        required: false,
        lookupTarget: "LifecycleState",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["ACTIVE", "RETIRED"],
        description: "Current lifecycle state",
      }),
      lookupField({
        name: "primaryOwnerPersonId",
        label: "Primary Owner Email",
        required: false,
        lookupTarget: "Person",
        lookupField: "email",
        lookupDisplayField: "email",
        examples: ["owner@barq.com"],
        description: "Primary owner person (email)",
        autoMap: ["owner", "owner_email", "primary_owner"],
      }),
      lookupField({
        name: "primaryOwnerOrgUnitId",
        label: "Owning Org Unit Code",
        required: false,
        lookupTarget: "OrganizationUnit",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["IT-OPS"],
        description: "Owning organizational unit",
        autoMap: ["org_unit", "department", "owning_unit"],
      }),
      lookupField({
        name: "locationId",
        label: "Location Code",
        required: false,
        lookupTarget: "Location",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["RYD-HQ", "JED-01"],
        description: "Physical location",
      }),
      lookupField({
        name: "linkedAssetId",
        label: "Linked Asset Tag",
        required: false,
        lookupTarget: "Asset",
        lookupField: "assetTag",
        lookupDisplayField: "assetTag",
        examples: ["SRV-001", "LAP-042"],
        description: "Linked physical asset (asset tag)",
        autoMap: ["asset", "asset_tag", "linked_asset"],
      }),
    ],
    templateInstructions: `
**Important Notes:**
- CI Key must be unique if provided
- CI Class, Lifecycle State, Owners, Location must exist in the system
- Criticality: LOW, MEDIUM, HIGH, CRITICAL
- Environment: PROD, UAT, DEV, DR, TEST, OTHER
    `.trim(),
  },

  // ========================================
  // CI_RELATIONSHIP
  // ========================================
  CI_RELATIONSHIP: {
    key: "CI_RELATIONSHIP",
    name: "CI Relationships",
    tableName: "CIRelationship",
    description: "Relationships between Configuration Items",
    category: "CMDB",
    featureFlag: FEATURE_FLAGS.CMDB,
    permission: PERMISSIONS.CI_RELATIONSHIPS_CREATE,
    viewPermission: PERMISSIONS.CI_RELATIONSHIPS_VIEW,
    uniqueFields: [],
    requiredFields: ["fromCiId", "toCiId", "relationshipTypeId"],
    lookupFields: ["fromCiId", "toCiId", "relationshipTypeId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateCIRelationshipsAction,
    icon: "Network",
    color: "#8b5cf6",
    fields: [
      lookupField({
        name: "fromCiId",
        label: "From CI Code",
        required: true,
        lookupTarget: "ConfigurationItem",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["SRV-WEB-01", "DB-PROD-01"],
        description: "Source Configuration Item",
      }),
      lookupField({
        name: "toCiId",
        label: "To CI Code",
        required: true,
        lookupTarget: "ConfigurationItem",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["SRV-APP-01", "STORAGE-01"],
        description: "Target Configuration Item",
      }),
      lookupField({
        name: "relationshipTypeId",
        label: "Relationship Type Code",
        required: true,
        lookupTarget: "RelationshipType",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DEPENDS_ON", "HOSTS", "CONNECTED_TO"],
        description: "Type of relationship",
      }),
      dateField({
        name: "validFrom",
        label: "Valid From",
        required: false,
        autoMap: ["valid_from", "start_date", "effective_from"],
      }),
      dateField({
        name: "validTo",
        label: "Valid To",
        required: false,
        autoMap: ["valid_to", "end_date", "effective_to"],
      }),
      notesField({ maxLength: 1000 }),
    ],
    templateInstructions: `
**Important Notes:**
- From CI and To CI must exist in the ConfigurationItem table
- Relationship Type must be defined and valid for the CI classes
- Valid From/To dates define the relationship timeframe
- Leave Valid To empty for ongoing relationships
    `.trim(),
  },

  // ========================================
  // RELATIONSHIP_TYPE
  // ========================================
  RELATIONSHIP_TYPE: {
    key: "RELATIONSHIP_TYPE",
    name: "Relationship Types",
    tableName: "RelationshipType",
    description: "Types of relationships between CIs",
    category: "CMDB",
    featureFlag: FEATURE_FLAGS.CMDB,
    permission: PERMISSIONS.RELATIONSHIP_TYPES_CREATE,
    viewPermission: PERMISSIONS.RELATIONSHIP_TYPES_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name"],
    lookupFields: [],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateRelationshipTypesAction,
    icon: "GitBranch",
    color: "#10b981",
    fields: [
      nameField({
        fieldName: "name",
        label: "Name",
        maxLength: 100,
        examples: ["Depends On", "Hosts", "Connected To"],
      }),
      codeField({
        entityName: "Relationship Type",
        examples: ["DEPENDS_ON", "HOSTS", "CONNECTED_TO"],
      }),
      descriptionField({ maxLength: 500 }),
      enumField({
        name: "direction",
        label: "Direction",
        required: true,
        enum: ["UNIDIRECTIONAL", "BIDIRECTIONAL"],
        defaultValue: "UNIDIRECTIONAL",
        description: "Relationship directionality",
      }),
      booleanField({
        name: "isImpacting",
        label: "Is Impacting",
        defaultValue: false,
        description: "Does this relationship affect CI availability?",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Code is auto-generated from name if not provided (uppercase with underscores)
- UNIDIRECTIONAL: One-way relationship (A → B)
- BIDIRECTIONAL: Two-way relationship (A ↔ B)
- Is Impacting: Mark true if failure of one CI affects the other
    `.trim(),
  },

  // ========================================
  // CI_CLASS
  // ========================================
  CI_CLASS: {
    key: "CI_CLASS",
    name: "CI Classes",
    tableName: "CIClass",
    description: "Configuration Item class definitions",
    category: "CMDB",
    featureFlag: FEATURE_FLAGS.CMDB,
    permission: PERMISSIONS.CI_CLASSES_CREATE,
    viewPermission: PERMISSIONS.CI_CLASSES_VIEW,
    uniqueFields: ["code"],
    requiredFields: ["name"],
    lookupFields: ["parentClassId", "lifecycleModelId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateCIClassesAction,
    icon: "Boxes",
    color: "#3b82f6",
    fields: [
      nameField({
        fieldName: "name",
        label: "Name",
        maxLength: 200,
        examples: ["Server", "Database", "Network Device"],
      }),
      codeField({
        entityName: "CI Class",
        examples: ["SERVER", "DATABASE", "NETWORK-DEVICE"],
      }),
      lookupField({
        name: "parentClassId",
        label: "Parent Class Code",
        required: false,
        lookupTarget: "CIClass",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["HARDWARE", "SOFTWARE"],
        description: "Parent class for inheritance",
      }),
      descriptionField({ maxLength: 5000 }),
      lookupField({
        name: "lifecycleModelId",
        label: "Lifecycle Model Code",
        required: false,
        lookupTarget: "LifecycleModel",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["HARDWARE-STD", "SOFTWARE-STD"],
        description: "Lifecycle model for CIs of this class",
      }),
      enumField({
        name: "defaultCriticality",
        label: "Default Criticality",
        required: false,
        enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        description: "Default criticality level for CIs",
      }),
      enumField({
        name: "defaultEnvironment",
        label: "Default Environment",
        required: false,
        enum: ["PROD", "UAT", "DEV", "DR", "TEST", "OTHER"],
        description: "Default environment type",
      }),
      booleanField({
        name: "isDiscoverable",
        label: "Is Discoverable",
        defaultValue: false,
        description: "Can CIs be auto-discovered?",
      }),
    ],
    templateInstructions: `
**Important Notes:**
- Code is auto-generated from name if not provided
- Parent Class enables inheritance of fields and behavior
- Lifecycle Model defines valid states for CIs of this class
- Criticality: LOW (minimal impact) to CRITICAL (business-critical)
- Environment: PROD (production), UAT (user acceptance), DEV (development), DR (disaster recovery), TEST, OTHER
    `.trim(),
  },

  // ========================================
  // CI_CLASS_FIELD
  // ========================================
  CI_CLASS_FIELD: {
    key: "CI_CLASS_FIELD",
    name: "CI Class Fields",
    tableName: "CIClassField",
    description: "Custom fields for CI classes",
    category: "CMDB",
    featureFlag: FEATURE_FLAGS.CMDB,
    permission: PERMISSIONS.CI_CLASS_FIELDS_CREATE,
    viewPermission: PERMISSIONS.CI_CLASS_FIELDS_VIEW,
    uniqueFields: [],
    requiredFields: ["ciClassId", "fieldDefinitionId"],
    lookupFields: ["ciClassId", "fieldDefinitionId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateCIClassFieldsAction,
    icon: "ListTree",
    color: "#f59e0b",
    fields: [
      lookupField({
        name: "ciClassId",
        label: "CI Class Code",
        required: true,
        lookupTarget: "CIClass",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["SERVER", "DATABASE"],
        description: "CI class to add field to",
      }),
      lookupField({
        name: "fieldDefinitionId",
        label: "Field Definition Name",
        required: true,
        lookupTarget: "CustomFieldDefinition",
        lookupField: "name",
        lookupDisplayField: "label",
        examples: ["cpu_cores", "memory_gb"],
        description: "Custom field definition",
      }),
      booleanField({
        name: "isRequired",
        label: "Is Required",
        defaultValue: false,
        description: "Is field required for CIs of this class?",
      }),
      booleanField({
        name: "isUnique",
        label: "Is Unique",
        defaultValue: false,
        description: "Must field value be unique?",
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
        description: "Display order in UI (lower = first)",
        autoMap: ["ui_order", "display_order", "sort_order"],
      },
      notesField({ maxLength: 5000 }),
    ],
    templateInstructions: `
**Important Notes:**
- CI Class and Field Definition must exist
- UI Order determines field display sequence (0 = first)
- Default Value is JSON format
- Leave Default Value empty if not needed
    `.trim(),
  },

  // ========================================
  // RELATIONSHIP_TYPE_SCOPE
  // ========================================
  RELATIONSHIP_TYPE_SCOPE: {
    key: "RELATIONSHIP_TYPE_SCOPE",
    name: "Relationship Type Scopes",
    tableName: "RelationshipTypeScope",
    description: "Valid relationship type scopes between CI classes",
    category: "CMDB",
    featureFlag: FEATURE_FLAGS.CMDB,
    permission: PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_CREATE,
    viewPermission: PERMISSIONS.RELATIONSHIP_TYPE_SCOPES_VIEW,
    uniqueFields: [],
    requiredFields: ["relationshipTypeId", "fromCiClassId", "toCiClassId"],
    lookupFields: ["relationshipTypeId", "fromCiClassId", "toCiClassId"],
    maxBatchSize: 100,
    bulkCreateAction: bulkCreateRelationshipTypeScopesAction,
    icon: "Filter",
    color: "#8b5cf6",
    fields: [
      lookupField({
        name: "relationshipTypeId",
        label: "Relationship Type Code",
        required: true,
        lookupTarget: "RelationshipType",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DEPENDS_ON", "HOSTS"],
        description: "Relationship type",
      }),
      lookupField({
        name: "fromCiClassId",
        label: "From CI Class Code",
        required: true,
        lookupTarget: "CIClass",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["SERVER", "APPLICATION"],
        description: "Source CI class",
      }),
      lookupField({
        name: "toCiClassId",
        label: "To CI Class Code",
        required: true,
        lookupTarget: "CIClass",
        lookupField: "code",
        lookupDisplayField: "name",
        examples: ["DATABASE", "SERVER"],
        description: "Target CI class",
      }),
      notesField({ maxLength: 5000 }),
    ],
    templateInstructions: `
**Important Notes:**
- Defines which CI classes can have specific relationship types
- Example: "HOSTS" relationship from SERVER to APPLICATION
- All referenced CI classes and relationship types must exist
    `.trim(),
  },
};
