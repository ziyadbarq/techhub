-- Microsoft sign-in users created before the sign-in hook applied the SSO
-- defaults (see src/infrastructure/services/auth/sso-user-defaults.ts):

-- 1. Microsoft authenticated their email: mark it verified. Accounts created
--    ahead of the first sign-in (admin, access-service picker, forms script)
--    were left unverified when Microsoft was linked to them.
UPDATE "users" u
SET "emailVerified" = CURRENT_TIMESTAMP
WHERE u."emailVerified" IS NULL
  AND EXISTS (
    SELECT 1 FROM "accounts" a
    WHERE a."userId" = u."id" AND a."provider" = 'microsoft'
  );

-- 2. Microsoft users with no role at all get the Viewer role (the employee
--    baseline). Anyone who already has a role keeps exactly what they have.
INSERT INTO "user_roles" ("id", "userId", "roleId", "createdAt")
SELECT 'sso_viewer_' || md5(u."id"), u."id", r."id", CURRENT_TIMESTAMP
FROM "users" u
JOIN "roles" r ON r."name" = 'viewer'
WHERE EXISTS (
    SELECT 1 FROM "accounts" a
    WHERE a."userId" = u."id" AND a."provider" = 'microsoft'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "user_roles" ur WHERE ur."userId" = u."id"
  )
ON CONFLICT DO NOTHING;
