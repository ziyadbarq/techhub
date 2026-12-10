/**
 * Unified Profile & Settings Page
 *
 * Combines the user's profile overview (info, linked person, assets, security)
 * and account settings/preferences (edit profile, 2FA, timezone, notifications)
 * into a single tabbed page.
 */

import { UserAvatar } from "@/components/shared/user-avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Mail, Calendar, Clock, Shield, User, Settings } from "lucide-react";
import Link from "next/link";
import { EmailVerificationBadge } from "@/components/auth/EmailVerificationBadge";
import { VerifyEmailButton } from "@/components/auth/VerifyEmailButton";
import { SettingsForm } from "@/components/settings/settings-form";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import {
  formatCalendarDate,
  formatDate,
  formatDateTime,
} from "@/lib/utils/date-format";
import { loadProfileSummary } from "../shared/profile-summary";

export const dynamic = "force-dynamic";

const isDateLike = (value: unknown): value is Date | string =>
  typeof value === "string" || value instanceof Date;

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ tab }, { user, person, assets, licenses, reservations, errors }] =
    await Promise.all([searchParams, loadProfileSummary()]);

  const container = getContainer();
  const prisma = container.get<PrismaClient>(DI_TOKENS.PrismaClient);
  const [userWithMetadata, orgUnit] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        twoFactorEnabled: true,
        lastLoginMethod: true,
        image: true,
        name: true,
      },
    }),
    person?.organizationUnitId && !person.orgUnitName
      ? prisma.organizationUnit.findUnique({
          where: { id: person.organizationUnitId },
          select: { name: true },
        })
      : null,
  ]);
  const resolvedOrgUnitName = person?.orgUnitName ?? orgUnit?.name ?? null;

  const isEmailVerified = Boolean(user.emailVerified);
  const defaultTab = tab === "settings" ? "settings" : "overview";

  // Format dates
  const emailVerificationStatus = isEmailVerified
    ? isDateLike(user.emailVerified)
      ? `Verified on ${formatDate(user.emailVerified)}`
      : "Email verified"
    : "Email not verified";

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      {/* Page Header */}
      <div className="mb-6">
        <h1 className="mb-1 text-3xl font-bold">Profile &amp; Settings</h1>
        <p className="text-muted-foreground">
          View your account overview and manage your profile, security, and
          preferences
        </p>
      </div>

      {errors.length > 0 && (
        <Card className="border-destructive/30 bg-destructive/5 mb-6">
          <CardHeader>
            <CardTitle className="text-destructive">
              We couldn&apos;t load everything
            </CardTitle>
            <CardDescription className="space-y-1">
              {errors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <Tabs defaultValue={defaultTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview" className="gap-2">
            <User className="h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="settings" className="gap-2">
            <Settings className="h-4 w-4" />
            Settings &amp; Preferences
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          {/* Profile Overview Card */}
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start gap-6">
                {/* Avatar */}
                <UserAvatar user={user} size="lg" />

                {/* User Details */}
                <div className="flex-1 space-y-4">
                  <div>
                    <h2 className="text-2xl font-semibold">
                      {user.name || "Anonymous User"}
                    </h2>
                    <div className="text-muted-foreground mt-2 flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <span>{user.email}</span>
                      <EmailVerificationBadge
                        isVerified={isEmailVerified}
                        showLabel
                        className="ml-2"
                      />
                    </div>
                  </div>

                  {/* Account Status */}
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="gap-1">
                      <Shield className="h-3 w-3" />
                      Active Account
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Account Details Card */}
          <Card>
            <CardHeader>
              <CardTitle>Account Details</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                {/* Member Since */}
                <div className="flex items-start gap-3 rounded-lg border p-4">
                  <div className="bg-primary/10 text-primary rounded-full p-2">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Member Since</p>
                    <p className="text-muted-foreground text-sm">
                      {formatDate(user.createdAt)}
                    </p>
                  </div>
                </div>

                {/* Last Login */}
                <div className="flex items-start gap-3 rounded-lg border p-4">
                  <div className="bg-primary/10 text-primary rounded-full p-2">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Last Login</p>
                    <p className="text-muted-foreground text-sm">
                      {formatDateTime(user.updatedAt)}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Linked Employee Record */}
          {person && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <CardTitle>Linked Employee Record</CardTitle>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/persons/${person.id}`}>Open Person Record</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-semibold">
                    {person.firstName} {person.lastName}
                  </p>
                  <Badge variant={person.isActive ? "default" : "secondary"}>
                    {person.isActive ? "Active" : "Inactive"}
                  </Badge>
                  {person.isExcluded && (
                    <Badge variant="outline">Excluded</Badge>
                  )}
                </div>

                <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  {person.title && <span>{person.title}</span>}
                  {resolvedOrgUnitName && <span>{resolvedOrgUnitName}</span>}
                  {person.department && (
                    <span>Department: {person.department}</span>
                  )}
                  {person.hireDate && (
                    <span>Hired: {formatCalendarDate(person.hireDate)}</span>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* My Assets Summary */}
          {person && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>My Assets</CardTitle>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/persons/${person.id}`}>
                      View all my assets
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <SummaryBadge
                    label="Assigned Assets"
                    value={assets.length}
                    description="Active assignments"
                  />
                  <SummaryBadge
                    label="Active Licenses"
                    value={licenses.length}
                    description="Allocated to you"
                  />
                  <SummaryBadge
                    label="Reservations"
                    value={reservations.length}
                    description="Upcoming/active"
                  />
                </div>

                {assets.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Recent Assets</p>
                    <div className="divide-border rounded-md border">
                      {assets.slice(0, 3).map((asset) => (
                        <div
                          key={asset.id}
                          className="flex items-center justify-between border-b px-4 py-3 last:border-b-0"
                        >
                          <div>
                            <p className="font-medium">
                              {asset.assetTag ?? "Asset"}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              Assigned {formatDate(asset.assignedAt)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Security Information */}
          <Card>
            <CardHeader>
              <CardTitle>Security</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div>
                  <p className="font-medium">Password</p>
                  <p className="text-muted-foreground text-sm">
                    Last updated recently
                  </p>
                </div>
                <Button variant="outline" size="sm" disabled>
                  Managed by SSO
                </Button>
              </div>

              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="flex items-center gap-3">
                  <EmailVerificationBadge isVerified={isEmailVerified} />
                  <div>
                    <p className="font-medium">Email Verification</p>
                    <p className="text-muted-foreground text-sm">
                      {emailVerificationStatus}
                    </p>
                  </div>
                </div>
                {!isEmailVerified && user.email && (
                  <VerifyEmailButton email={user.email} />
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings">
          <SettingsForm
            user={{
              ...user,
              twoFactorEnabled: userWithMetadata?.twoFactorEnabled ?? false,
              lastLoginMethod: userWithMetadata?.lastLoginMethod ?? null,
              image: userWithMetadata?.image ?? user.image,
              name: userWithMetadata?.name ?? user.name,
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface SummaryBadgeProps {
  label: string;
  value: number;
  description?: string;
}

function SummaryBadge({ label, value, description }: SummaryBadgeProps) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="text-2xl font-semibold">{value}</p>
      {description && (
        <p className="text-muted-foreground text-xs">{description}</p>
      )}
    </div>
  );
}
