-- CreateEnum
CREATE TYPE "AdminAlertLevel" AS ENUM ('WARN', 'ERROR');

-- CreateEnum
CREATE TYPE "AdminAlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED');

-- DropIndex
DROP INDEX "assets_assetTag_trgm_idx";

-- DropIndex
DROP INDEX "assets_serialNumber_trgm_idx";

-- DropIndex
DROP INDEX "configuration_items_ciKey_trgm_idx";

-- DropIndex
DROP INDEX "configuration_items_name_trgm_idx";

-- DropIndex
DROP INDEX "intune_devices_deviceName_trgm_idx";

-- DropIndex
DROP INDEX "intune_devices_serialNumber_trgm_idx";

-- DropIndex
DROP INDEX "intune_devices_userDisplayName_trgm_idx";

-- DropIndex
DROP INDEX "intune_devices_userPrincipalName_trgm_idx";

-- DropIndex
DROP INDEX "knowledge_articles_plainText_trgm_idx";

-- DropIndex
DROP INDEX "knowledge_articles_title_trgm_idx";

-- DropIndex
DROP INDEX "notifications_emailTo_trgm_idx";

-- DropIndex
DROP INDEX "notifications_subject_trgm_idx";

-- DropIndex
DROP INDEX "persons_email_trgm_idx";

-- DropIndex
DROP INDEX "persons_employeeId_trgm_idx";

-- DropIndex
DROP INDEX "persons_firstName_trgm_idx";

-- DropIndex
DROP INDEX "persons_lastName_trgm_idx";

-- DropIndex
DROP INDEX "requests_referenceNumber_trgm_idx";

-- CreateTable
CREATE TABLE "admin_alerts" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "level" "AdminAlertLevel" NOT NULL,
    "source" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "context" JSONB,
    "status" "AdminAlertStatus" NOT NULL DEFAULT 'OPEN',
    "occurrenceCount" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedById" TEXT,

    CONSTRAINT "admin_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_alerts_fingerprint_key" ON "admin_alerts"("fingerprint");

-- CreateIndex
CREATE INDEX "admin_alerts_status_lastSeenAt_idx" ON "admin_alerts"("status", "lastSeenAt");

-- CreateIndex
CREATE INDEX "admin_alerts_level_idx" ON "admin_alerts"("level");
