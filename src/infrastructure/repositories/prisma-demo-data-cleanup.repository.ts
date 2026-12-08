/**
 * Prisma Demo Data Cleanup Repository
 *
 * Single source of truth for both the Admin UI demo cleanup action and the
 * CLI script (`scripts/one-time/cleanup-demo-data.ts`).
 */

import { inject, injectable } from "inversify";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import type { ILoggerService } from "@/core/services";
import { ValidationError } from "@/core/domain/errors/validation.error";
import { PERSON_DATA } from "@/infrastructure/database/prisma/seed-config-foundation";
import { SEED_QUANTITIES } from "@/infrastructure/database/prisma/seed-config";
import { generateAssetTag } from "@/infrastructure/database/prisma/seed-utils";
import type {
  DemoDataCleanupBlocker,
  DemoDataCleanupCounts,
  DemoDataCleanupPreview,
  DemoDataCleanupResult,
  IDemoDataCleanupRepository,
} from "@/core/repositories/demo-data-cleanup.repository.interface";

interface DemoAssetIdentity {
  assetTag: string;
  serialNumber: RegExp;
}

function getDemoAssetIdentities(): DemoAssetIdentity[] {
  let sequence = 0;
  const identities: DemoAssetIdentity[] = [];

  for (const [categoryCode, quantity] of Object.entries(
    SEED_QUANTITIES.ASSETS_PER_CATEGORY,
  )) {
    for (let i = 1; i <= quantity; i += 1) {
      sequence += 1;
      identities.push({
        assetTag: generateAssetTag(categoryCode, sequence),
        serialNumber: new RegExp(
          `^${categoryCode.substring(0, 4).toUpperCase()}\\d{4}${String(
            sequence,
          ).padStart(6, "0")}$`,
        ),
      });
    }
  }

  return identities;
}

@injectable()
export class PrismaDemoDataCleanupRepository implements IDemoDataCleanupRepository {
  constructor(
    @inject(DI_TOKENS.PrismaClient)
    private readonly prisma: PrismaClient,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger?: ILoggerService,
  ) {}

  private async findDemoRecords() {
    const personConfigByEmail = new Map(
      PERSON_DATA.map((person) => [person.email.toLowerCase(), person]),
    );
    const personCandidates = await this.prisma.person.findMany({
      where: { email: { in: [...personConfigByEmail.keys()] } },
      select: {
        id: true,
        azureAdId: true,
        userId: true,
        firstName: true,
        lastName: true,
        email: true,
      },
    });
    const protectedPersonCandidates = personCandidates.filter((person) => {
      const config = personConfigByEmail.get(person.email.toLowerCase());
      return (
        person.azureAdId !== null ||
        person.userId !== null ||
        !config ||
        person.firstName !== config.firstName ||
        person.lastName !== config.lastName
      );
    });
    const persons = personCandidates.filter(
      (person) => !protectedPersonCandidates.includes(person),
    );

    const identities = getDemoAssetIdentities();
    const identitiesByTag = new Map(
      identities.map((identity) => [identity.assetTag, identity]),
    );
    const assetCandidates = await this.prisma.asset.findMany({
      where: { assetTag: { in: [...identitiesByTag.keys()] } },
      select: {
        id: true,
        assetTag: true,
        serialNumber: true,
        vendorId: true,
        contractId: true,
        currentStockLocationId: true,
        owningOrgUnitId: true,
        attributes: true,
        note: true,
        createdById: true,
        updatedById: true,
      },
    });
    const protectedAssetCandidates = assetCandidates.filter((asset) => {
      const identity = identitiesByTag.get(asset.assetTag);
      return (
        !identity ||
        !asset.serialNumber ||
        !identity.serialNumber.test(asset.serialNumber) ||
        asset.vendorId !== null ||
        asset.contractId !== null ||
        asset.currentStockLocationId !== null ||
        asset.owningOrgUnitId !== null ||
        asset.attributes !== null ||
        asset.note !== null ||
        asset.createdById !== null ||
        asset.updatedById !== null
      );
    });
    const assets = assetCandidates.filter(
      (asset) => !protectedAssetCandidates.includes(asset),
    );

    return {
      totalConfiguredPersons: PERSON_DATA.length,
      totalConfiguredAssets: identities.length,
      assets,
      persons,
      protectedAssetCandidates,
      protectedPersonCandidates,
    };
  }

  private async getCleanupCounts(
    assetIds: string[],
    personIds: string[],
  ): Promise<DemoDataCleanupCounts> {
    const reservationIds = (
      await this.prisma.assetReservation.findMany({
        where: { assetId: { in: assetIds } },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const disposalIds = (
      await this.prisma.assetDisposal.findMany({
        where: { assetId: { in: assetIds } },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const scheduleIds = (
      await this.prisma.maintenanceSchedule.findMany({
        where: { assetId: { in: assetIds } },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const campaignIds = (
      await this.prisma.verificationCampaign.findMany({
        where: {
          createdById: { in: personIds },
          items: { some: { targetType: "ASSET", targetId: { in: assetIds } } },
        },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const checkoutIds = (
      await this.prisma.assetKitCheckout.findMany({
        where: {
          OR: [
            { checkedOutById: { in: personIds } },
            {
              AND: [
                { assigneeType: "PERSON" },
                { assigneeId: { in: personIds } },
              ],
            },
          ],
        },
        select: { id: true },
      })
    ).map(({ id }) => id);

    const [
      assetAssignments,
      assetKitCheckoutItems,
      assetKitCheckouts,
      assetReservationConflicts,
      assetReservations,
      auditLogs,
      configurationItemsUnlinked,
      dataOwnershipsUnlinked,
      disposalApprovals,
      disposalDocuments,
      assetDisposals,
      intuneDevicesUnlinked,
      maintenanceRecords,
      maintenanceSchedules,
      serviceAssetsUnlinked,
      serviceOwnerships,
      stockMovements,
      verificationItems,
      verificationItemsUnlinked,
      verificationCampaigns,
      warranties,
    ] = await Promise.all([
      this.prisma.assetAssignment.count({
        where: { assetId: { in: assetIds } },
      }),
      this.prisma.assetKitCheckoutItem.count({
        where: {
          OR: [
            { assetId: { in: assetIds } },
            { kitCheckoutId: { in: checkoutIds } },
          ],
        },
      }),
      Promise.resolve(checkoutIds.length),
      this.prisma.assetReservationConflict.count({
        where: {
          OR: [
            { reservationId: { in: reservationIds } },
            { conflictingReservationId: { in: reservationIds } },
          ],
        },
      }),
      Promise.resolve(reservationIds.length),
      this.prisma.auditLogEntry.count({
        where: { changedById: { in: personIds } },
      }),
      this.prisma.configurationItem.count({
        where: {
          OR: [
            { linkedAssetId: { in: assetIds } },
            { primaryOwnerPersonId: { in: personIds } },
          ],
        },
      }),
      this.prisma.dataOwnership.count({
        where: { ownerPersonId: { in: personIds } },
      }),
      this.prisma.disposalApproval.count({
        where: {
          OR: [
            { disposalId: { in: disposalIds } },
            { approverId: { in: personIds } },
          ],
        },
      }),
      this.prisma.disposalDocument.count({
        where: {
          OR: [
            { disposalId: { in: disposalIds } },
            { uploadedById: { in: personIds } },
          ],
        },
      }),
      Promise.resolve(disposalIds.length),
      this.prisma.intuneDevice.count({
        where: {
          OR: [
            { linkedAssetId: { in: assetIds } },
            { linkedPersonId: { in: personIds } },
          ],
        },
      }),
      this.prisma.maintenanceRecord.count({
        where: {
          OR: [
            { assetId: { in: assetIds } },
            { maintenanceScheduleId: { in: scheduleIds } },
          ],
        },
      }),
      Promise.resolve(scheduleIds.length),
      this.prisma.serviceAsset.count({ where: { assetId: { in: assetIds } } }),
      this.prisma.serviceOwnership.count({
        where: { personId: { in: personIds } },
      }),
      this.prisma.stockMovement.count({
        where: {
          OR: [
            { assetId: { in: assetIds } },
            { performedById: { in: personIds } },
          ],
        },
      }),
      this.prisma.verificationItem.count({
        where: { verificationCampaignId: { in: campaignIds } },
      }),
      this.prisma.verificationItem.count({
        where: {
          targetType: "ASSET",
          targetId: { in: assetIds },
          verificationCampaignId: { notIn: campaignIds },
        },
      }),
      Promise.resolve(campaignIds.length),
      this.prisma.warranty.count({ where: { assetId: { in: assetIds } } }),
    ]);

    return {
      persons: personIds.length,
      assets: assetIds.length,
      assetAssignments,
      assetKitCheckoutItems,
      assetKitCheckouts,
      assetReservationConflicts,
      assetReservations,
      auditLogs,
      configurationItemsUnlinked,
      dataOwnershipsUnlinked,
      disposalApprovals,
      disposalDocuments,
      assetDisposals,
      intuneDevicesUnlinked,
      maintenanceRecords,
      maintenanceSchedules,
      serviceAssetsUnlinked,
      serviceOwnerships,
      stockMovements,
      verificationItems,
      verificationItemsUnlinked,
      verificationCampaigns,
      warranties,
    };
  }

  private async findUnexpectedRestrictReferences(
    assetIds: string[],
    personIds: string[],
  ): Promise<DemoDataCleanupBlocker[]> {
    const selectedDisposalIds = (
      await this.prisma.assetDisposal.findMany({
        where: { assetId: { in: assetIds } },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const selectedReservationIds = (
      await this.prisma.assetReservation.findMany({
        where: { assetId: { in: assetIds } },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const selectedCampaignIds = (
      await this.prisma.verificationCampaign.findMany({
        where: {
          createdById: { in: personIds },
          items: { some: { targetType: "ASSET", targetId: { in: assetIds } } },
        },
        select: { id: true },
      })
    ).map(({ id }) => id);
    const checkoutIdsWithDemoAssets = (
      await this.prisma.assetKitCheckout.findMany({
        where: { items: { some: { assetId: { in: assetIds } } } },
        select: { id: true },
      })
    ).map(({ id }) => id);

    const blockers = await Promise.all([
      this.prisma.attachment.count({
        where: { uploadedById: { in: personIds } },
      }),
      this.prisma.auditLogEntry.count({
        where: { changedById: { in: personIds } },
      }),
      this.prisma.reportSchedule.count({
        where: { createdById: { in: personIds } },
      }),
      this.prisma.stockMovement.count({
        where: {
          performedById: { in: personIds },
          assetId: { notIn: assetIds },
        },
      }),
      this.prisma.assetReservation.count({
        where: {
          reservedById: { in: personIds },
          id: { notIn: selectedReservationIds },
        },
      }),
      this.prisma.assetDisposal.count({
        where: {
          initiatedById: { in: personIds },
          id: { notIn: selectedDisposalIds },
        },
      }),
      this.prisma.disposalApproval.count({
        where: {
          approverId: { in: personIds },
          disposalId: { notIn: selectedDisposalIds },
        },
      }),
      this.prisma.disposalDocument.count({
        where: {
          uploadedById: { in: personIds },
          disposalId: { notIn: selectedDisposalIds },
        },
      }),
      this.prisma.assetKitCheckout.count({
        where: {
          checkedOutById: { in: personIds },
          items: { none: { assetId: { in: assetIds } } },
        },
      }),
      this.prisma.assetKitCheckout.count({
        where: {
          id: { in: checkoutIdsWithDemoAssets },
          items: { some: { assetId: { notIn: assetIds } } },
        },
      }),
      this.prisma.verificationCampaign.count({
        where: {
          createdById: { in: personIds },
          id: { notIn: selectedCampaignIds },
        },
      }),
      this.prisma.verificationItem.count({
        where: {
          verificationCampaignId: { in: selectedCampaignIds },
          OR: [
            { targetType: { not: "ASSET" } },
            { targetId: { notIn: assetIds } },
          ],
        },
      }),
    ]);

    const labels = [
      "attachments",
      "audit logs",
      "report schedules",
      "stock movements on non-demo assets",
      "reservations outside the cleanup set",
      "disposals outside the cleanup set",
      "disposal approvals outside the cleanup set",
      "disposal documents outside the cleanup set",
      "kit checkouts without demo assets",
      "kit checkouts containing non-demo assets",
      "verification campaigns without demo assets",
      "verification items outside the demo asset set",
    ];

    return blockers
      .map((count, index) => ({ count, label: labels[index] }))
      .filter(({ count }) => count > 0);
  }

  private async applyCleanup(
    assetIds: string[],
    personIds: string[],
  ): Promise<void> {
    if (assetIds.length === 0 && personIds.length === 0) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const disposalIds = (
        await tx.assetDisposal.findMany({
          where: { assetId: { in: assetIds } },
          select: { id: true },
        })
      ).map(({ id }) => id);
      const reservationIds = (
        await tx.assetReservation.findMany({
          where: { assetId: { in: assetIds } },
          select: { id: true },
        })
      ).map(({ id }) => id);
      const scheduleIds = (
        await tx.maintenanceSchedule.findMany({
          where: { assetId: { in: assetIds } },
          select: { id: true },
        })
      ).map(({ id }) => id);
      const campaignIds = (
        await tx.verificationCampaign.findMany({
          where: {
            createdById: { in: personIds },
            items: {
              some: { targetType: "ASSET", targetId: { in: assetIds } },
            },
          },
          select: { id: true },
        })
      ).map(({ id }) => id);
      const checkoutIds = (
        await tx.assetKitCheckout.findMany({
          where: { items: { some: { assetId: { in: assetIds } } } },
          select: { id: true },
        })
      ).map(({ id }) => id);

      await tx.assetKitCheckoutItem.deleteMany({
        where: {
          OR: [
            { assetId: { in: assetIds } },
            { kitCheckoutId: { in: checkoutIds } },
          ],
        },
      });
      await tx.assetKitCheckout.deleteMany({
        where: { id: { in: checkoutIds } },
      });
      await tx.assetReservationConflict.deleteMany({
        where: {
          OR: [
            { reservationId: { in: reservationIds } },
            { conflictingReservationId: { in: reservationIds } },
          ],
        },
      });
      await tx.assetReservation.deleteMany({
        where: { id: { in: reservationIds } },
      });
      await tx.disposalDocument.deleteMany({
        where: { disposalId: { in: disposalIds } },
      });
      await tx.disposalApproval.deleteMany({
        where: { disposalId: { in: disposalIds } },
      });
      await tx.assetDisposal.deleteMany({ where: { id: { in: disposalIds } } });
      await tx.maintenanceRecord.deleteMany({
        where: {
          OR: [
            { assetId: { in: assetIds } },
            { maintenanceScheduleId: { in: scheduleIds } },
          ],
        },
      });
      await tx.maintenanceSchedule.deleteMany({
        where: { id: { in: scheduleIds } },
      });
      await tx.warranty.deleteMany({ where: { assetId: { in: assetIds } } });
      await tx.assetAssignment.deleteMany({
        where: { assetId: { in: assetIds } },
      });
      await tx.stockMovement.deleteMany({
        where: {
          OR: [
            { assetId: { in: assetIds } },
            { performedById: { in: personIds } },
          ],
        },
      });
      await tx.verificationItem.deleteMany({
        where: {
          OR: [
            { verificationCampaignId: { in: campaignIds } },
            { targetType: "ASSET", targetId: { in: assetIds } },
          ],
        },
      });
      await tx.verificationCampaign.deleteMany({
        where: { id: { in: campaignIds } },
      });
      await tx.serviceOwnership.deleteMany({
        where: { personId: { in: personIds } },
      });

      await tx.configurationItem.updateMany({
        where: { linkedAssetId: { in: assetIds } },
        data: { linkedAssetId: null },
      });
      await tx.configurationItem.updateMany({
        where: { primaryOwnerPersonId: { in: personIds } },
        data: { primaryOwnerPersonId: null },
      });
      await tx.serviceAsset.updateMany({
        where: { assetId: { in: assetIds } },
        data: { assetId: null },
      });
      await tx.intuneDevice.updateMany({
        where: { linkedAssetId: { in: assetIds } },
        data: { linkedAssetId: null },
      });
      await tx.intuneDevice.updateMany({
        where: { linkedPersonId: { in: personIds } },
        data: { linkedPersonId: null },
      });
      await tx.dataOwnership.updateMany({
        where: { ownerPersonId: { in: personIds } },
        data: { ownerPersonId: null },
      });
      await tx.assetReservation.updateMany({
        where: { reservedForPersonId: { in: personIds } },
        data: { reservedForPersonId: null },
      });
      await tx.assetDisposal.updateMany({
        where: { approvedById: { in: personIds } },
        data: { approvedById: null },
      });

      await tx.asset.deleteMany({ where: { id: { in: assetIds } } });
      await tx.person.deleteMany({ where: { id: { in: personIds } } });
    });
  }

  async preview(): Promise<DemoDataCleanupPreview> {
    const {
      totalConfiguredPersons,
      totalConfiguredAssets,
      assets,
      persons,
      protectedAssetCandidates,
      protectedPersonCandidates,
    } = await this.findDemoRecords();

    const assetIds = assets.map(({ id }) => id);
    const personIds = persons.map(({ id }) => id);
    const [counts, blockers] = await Promise.all([
      this.getCleanupCounts(assetIds, personIds),
      this.findUnexpectedRestrictReferences(assetIds, personIds),
    ]);

    return {
      totalConfiguredPersons,
      totalConfiguredAssets,
      matchedPersonEmails: persons.map(({ email }) => email),
      matchedAssetTags: assets.map(({ assetTag }) => assetTag),
      protectedPersonEmails: protectedPersonCandidates.map(
        ({ email }) => email,
      ),
      protectedAssetTags: protectedAssetCandidates.map(
        ({ assetTag }) => assetTag,
      ),
      counts,
      blockers,
      canApply:
        blockers.length === 0 && (assets.length > 0 || persons.length > 0),
    };
  }

  async execute(): Promise<DemoDataCleanupResult> {
    const {
      assets,
      persons,
      protectedAssetCandidates,
      protectedPersonCandidates,
    } = await this.findDemoRecords();

    const assetIds = assets.map(({ id }) => id);
    const personIds = persons.map(({ id }) => id);

    const blockers = await this.findUnexpectedRestrictReferences(
      assetIds,
      personIds,
    );
    if (blockers.length > 0) {
      throw new ValidationError(
        `Cleanup stopped because demo persons are referenced by unexpected production records: ${blockers
          .map(({ count, label }) => `${label}=${count}`)
          .join(", ")}`,
      );
    }

    const counts = await this.getCleanupCounts(assetIds, personIds);
    await this.applyCleanup(assetIds, personIds);

    this.logger?.warn("Demo data cleanup applied", {
      deletedAssets: assets.length,
      deletedPersons: persons.length,
      protectedAssets: protectedAssetCandidates.length,
      protectedPersons: protectedPersonCandidates.length,
    });

    return {
      deletedPersonEmails: persons.map(({ email }) => email),
      deletedAssetTags: assets.map(({ assetTag }) => assetTag),
      protectedPersonEmails: protectedPersonCandidates.map(
        ({ email }) => email,
      ),
      protectedAssetTags: protectedAssetCandidates.map(
        ({ assetTag }) => assetTag,
      ),
      counts,
    };
  }
}
