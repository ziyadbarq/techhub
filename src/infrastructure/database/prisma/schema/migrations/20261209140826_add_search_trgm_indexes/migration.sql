-- Enable pg_trgm for fast leading-wildcard ILIKE '%term%' searches
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex (missing B-tree sort/lookup indexes)
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "requests_referenceNumber_idx" ON "requests"("referenceNumber");

-- CreateIndex
CREATE INDEX "requests_updatedAt_idx" ON "requests"("updatedAt");

-- Trigram GIN indexes for ILIKE search acceleration
CREATE INDEX IF NOT EXISTS "assets_assetTag_trgm_idx" ON "assets" USING GIN ("assetTag" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "assets_serialNumber_trgm_idx" ON "assets" USING GIN ("serialNumber" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "persons_firstName_trgm_idx" ON "persons" USING GIN ("firstName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "persons_lastName_trgm_idx" ON "persons" USING GIN ("lastName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "persons_email_trgm_idx" ON "persons" USING GIN ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "persons_employeeId_trgm_idx" ON "persons" USING GIN ("employeeId" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "configuration_items_name_trgm_idx" ON "configuration_items" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "configuration_items_ciKey_trgm_idx" ON "configuration_items" USING GIN ("ciKey" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "intune_devices_deviceName_trgm_idx" ON "intune_devices" USING GIN ("deviceName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "intune_devices_serialNumber_trgm_idx" ON "intune_devices" USING GIN ("serialNumber" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "intune_devices_userPrincipalName_trgm_idx" ON "intune_devices" USING GIN ("userPrincipalName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "intune_devices_userDisplayName_trgm_idx" ON "intune_devices" USING GIN ("userDisplayName" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "requests_referenceNumber_trgm_idx" ON "requests" USING GIN ("referenceNumber" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "notifications_emailTo_trgm_idx" ON "notifications" USING GIN ("emailTo" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "notifications_subject_trgm_idx" ON "notifications" USING GIN ("subject" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "knowledge_articles_title_trgm_idx" ON "knowledge_articles" USING GIN ("title" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "knowledge_articles_plainText_trgm_idx" ON "knowledge_articles" USING GIN ("plainText" gin_trgm_ops);
