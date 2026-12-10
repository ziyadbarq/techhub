-- Give the System Administrator the System Alerts permissions in environments
-- that already exist.
--
-- Why a migration: the production seed only runs on an empty database, and
-- seed-rbac-permissions registers permission definitions without granting
-- them to any role. Databases created before the admin alerts inbox would
-- otherwise have no route to /admin/alerts for the System Administrator.
--
-- Additive and idempotent: missing permissions are created (same definitions
-- as seed-rbac-permissions.ts); existing ones are left as they are; only the
-- system-administrator role receives grants. No other role changes.

INSERT INTO "permissions" ("id", "name", "displayName", "description", "resource", "action", "isSystem", "isActive", "createdAt", "updatedAt")
VALUES
  ('perm_system_alerts_view', 'system-alerts:view', 'View System Alerts', 'View warnings and errors recorded for administrators', 'system-alerts', 'view', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('perm_system_alerts_manage', 'system-alerts:manage', 'Manage System Alerts', 'Acknowledge system alerts', 'system-alerts', 'manage', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role_permissions" ("id", "roleId", "permissionId", "createdAt")
SELECT 'rp_' || md5(r."id" || ':' || p."id"), r."id", p."id", CURRENT_TIMESTAMP
FROM "roles" r
JOIN "permissions" p ON p."name" IN ('system-alerts:view', 'system-alerts:manage')
WHERE r."name" = 'system-administrator'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
