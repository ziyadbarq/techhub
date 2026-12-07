-- CreateEnum
CREATE TYPE "notification_email_status" AS ENUM ('SENT', 'FAILED');

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN "emailTo" TEXT,
ADD COLUMN "emailStatus" "notification_email_status",
ADD COLUMN "emailError" TEXT;

-- CreateTable
CREATE TABLE "workflow_email_settings" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_email_settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "notifications_channel_createdAt_idx" ON "notifications"("channel", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_templateKey_createdAt_idx" ON "notifications"("templateKey", "createdAt");
