import { URL } from "node:url";

import { prisma, pool } from "../../src/infrastructure/database/prisma/client";
import { PERSON_DATA } from "../../src/infrastructure/database/prisma/seed-config-foundation";
import { SEED_QUANTITIES } from "../../src/infrastructure/database/prisma/seed-config";
import { generateAssetTag } from "../../src/infrastructure/database/prisma/seed-utils";

interface DemoAssetIdentity {
  assetTag: string;
  serialNumber: RegExp;
}

interface CleanupCounts {
  persons: number;
  assets: number;
  assetAssignments: number;
  assetKitCheckoutItems: number;
  assetKitCheckouts: number;
  assetReservationConflicts: number;
  assetReservations: number;
  auditLogs: number;
  configurationItemsUnlinked: number;
  dataOwnershipsUnlinked: number;
  disposalApprovals: number;
  disposalDocuments: number;
  assetDisposals: number;
  intuneDevicesUnlinked: number;
  maintenanceRecords: number;
  maintenanceSchedules: number;
  serviceAssetsUnlinked: number;
  serviceOwnerships: number;
  stockMovements: number;
  verificationItems: number;
  verificationItemsUnlinked: number;
  verificationCampaigns: number;
  warranties: number;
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

function getDatabaseTarget(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is required. Load the target database credentials in the environment before running this script.",
    );
  }

  const url = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(
      `DATABASE_URL must use postgres:// or postgresql://; received ${url.protocol}`,
    );
  }
  if (!url.hostname || url.pathname === "/") {
    throw new Error("DATABASE_URL must include a database host and name");
  }

  return `${url.hostname}:${url.port || "5432"}${decodeURIComponent(url.pathname)}`;
}

function parseArguments(): { apply: boolean } {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const supported = new Set(["--apply"]);
  const unknown = args.filter((arg) => !supported.has(arg));

  if (unknown.length > 0) {
    throw new Error(`Unknown argument(s): ${unknown.join(", ")}`);
  }

  return { apply };
}

async function findDemoRecords() {
  const personConfigByEmail = new Map(
    PERSON_DATA.map((person) => [person.email.toLowerCase(), person]),
  );
  const personCandidates = await prisma.person.findMany({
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

  const identitiesByTag = new Map(
    getDemoAssetIdentities().map((identity) => [identity.assetTag, identity]),
  );
  const assetCandidates = await prisma.asset.findMany({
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
    assets,
    persons,
    protectedAssetCandidates,
    protectedPersonCandidates,
  };
}

async function getCleanupCounts(
  assetIds: string[],
  personIds: string[],
): Promise<CleanupCounts> {
  const reservationIds = (
    await prisma.assetReservation.findMany({
      where: { assetId: { in: assetIds } },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const disposalIds = (
    await prisma.assetDisposal.findMany({
      where: { assetId: { in: assetIds } },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const scheduleIds = (
    await prisma.maintenanceSchedule.findMany({
      where: { assetId: { in: assetIds } },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const campaignIds = (
    await prisma.verificationCampaign.findMany({
      where: {
        createdById: { in: personIds },
        items: { some: { targetType: "ASSET", targetId: { in: assetIds } } },
      },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const checkoutIds = (
    await prisma.assetKitCheckout.findMany({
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
    prisma.assetAssignment.count({ where: { assetId: { in: assetIds } } }),
    prisma.assetKitCheckoutItem.count({
      where: {
        OR: [
          { assetId: { in: assetIds } },
          { kitCheckoutId: { in: checkoutIds } },
        ],
      },
    }),
    Promise.resolve(checkoutIds.length),
    prisma.assetReservationConflict.count({
      where: {
        OR: [
          { reservationId: { in: reservationIds } },
          { conflictingReservationId: { in: reservationIds } },
        ],
      },
    }),
    Promise.resolve(reservationIds.length),
    prisma.auditLogEntry.count({ where: { changedById: { in: personIds } } }),
    prisma.configurationItem.count({
      where: {
        OR: [
          { linkedAssetId: { in: assetIds } },
          { primaryOwnerPersonId: { in: personIds } },
        ],
      },
    }),
    prisma.dataOwnership.count({
      where: { ownerPersonId: { in: personIds } },
    }),
    prisma.disposalApproval.count({
      where: {
        OR: [
          { disposalId: { in: disposalIds } },
          { approverId: { in: personIds } },
        ],
      },
    }),
    prisma.disposalDocument.count({
      where: {
        OR: [
          { disposalId: { in: disposalIds } },
          { uploadedById: { in: personIds } },
        ],
      },
    }),
    Promise.resolve(disposalIds.length),
    prisma.intuneDevice.count({
      where: {
        OR: [
          { linkedAssetId: { in: assetIds } },
          { linkedPersonId: { in: personIds } },
        ],
      },
    }),
    prisma.maintenanceRecord.count({
      where: {
        OR: [
          { assetId: { in: assetIds } },
          { maintenanceScheduleId: { in: scheduleIds } },
        ],
      },
    }),
    Promise.resolve(scheduleIds.length),
    prisma.serviceAsset.count({ where: { assetId: { in: assetIds } } }),
    prisma.serviceOwnership.count({
      where: { personId: { in: personIds } },
    }),
    prisma.stockMovement.count({
      where: {
        OR: [
          { assetId: { in: assetIds } },
          { performedById: { in: personIds } },
        ],
      },
    }),
    prisma.verificationItem.count({
      where: { verificationCampaignId: { in: campaignIds } },
    }),
    prisma.verificationItem.count({
      where: {
        targetType: "ASSET",
        targetId: { in: assetIds },
        verificationCampaignId: { notIn: campaignIds },
      },
    }),
    Promise.resolve(campaignIds.length),
    prisma.warranty.count({ where: { assetId: { in: assetIds } } }),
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

async function assertNoUnexpectedRestrictReferences(
  assetIds: string[],
  personIds: string[],
) {
  const selectedDisposalIds = (
    await prisma.assetDisposal.findMany({
      where: { assetId: { in: assetIds } },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const selectedReservationIds = (
    await prisma.assetReservation.findMany({
      where: { assetId: { in: assetIds } },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const selectedCampaignIds = (
    await prisma.verificationCampaign.findMany({
      where: {
        createdById: { in: personIds },
        items: { some: { targetType: "ASSET", targetId: { in: assetIds } } },
      },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const checkoutIdsWithDemoAssets = (
    await prisma.assetKitCheckout.findMany({
      where: { items: { some: { assetId: { in: assetIds } } } },
      select: { id: true },
    })
  ).map(({ id }) => id);
  const blockers = await Promise.all([
    prisma.attachment.count({ where: { uploadedById: { in: personIds } } }),
    prisma.auditLogEntry.count({ where: { changedById: { in: personIds } } }),
    prisma.reportSchedule.count({ where: { createdById: { in: personIds } } }),
    prisma.stockMovement.count({
      where: {
        performedById: { in: personIds },
        assetId: { notIn: assetIds },
      },
    }),
    prisma.assetReservation.count({
      where: {
        reservedById: { in: personIds },
        id: { notIn: selectedReservationIds },
      },
    }),
    prisma.assetDisposal.count({
      where: {
        initiatedById: { in: personIds },
        id: { notIn: selectedDisposalIds },
      },
    }),
    prisma.disposalApproval.count({
      where: {
        approverId: { in: personIds },
        disposalId: { notIn: selectedDisposalIds },
      },
    }),
    prisma.disposalDocument.count({
      where: {
        uploadedById: { in: personIds },
        disposalId: { notIn: selectedDisposalIds },
      },
    }),
    prisma.assetKitCheckout.count({
      where: {
        checkedOutById: { in: personIds },
        items: { none: { assetId: { in: assetIds } } },
      },
    }),
    prisma.assetKitCheckout.count({
      where: {
        id: { in: checkoutIdsWithDemoAssets },
        items: { some: { assetId: { notIn: assetIds } } },
      },
    }),
    prisma.verificationCampaign.count({
      where: {
        createdById: { in: personIds },
        id: { notIn: selectedCampaignIds },
      },
    }),
    prisma.verificationItem.count({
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
  const unexpected = blockers
    .map((count, index) => ({ count, label: labels[index] }))
    .filter(({ count }) => count > 0);

  if (unexpected.length > 0) {
    throw new Error(
      `Cleanup stopped because demo persons are referenced by unexpected production records: ${unexpected
        .map(({ count, label }) => `${label}=${count}`)
        .join(", ")}`,
    );
  }
}

async function applyCleanup(assetIds: string[], personIds: string[]) {
  await prisma.$transaction(async (tx) => {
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

async function main() {
  const { apply } = parseArguments();
  const target = getDatabaseTarget();

  console.log(`Database target: ${target}`);
  const {
    assets,
    persons,
    protectedAssetCandidates,
    protectedPersonCandidates,
  } = await findDemoRecords();

  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN"}`);
  console.log(
    `Exact demo matches: ${persons.length}/${PERSON_DATA.length} persons, ${assets.length}/64 assets`,
  );
  console.log(
    "Demo person emails:",
    persons.map(({ email }) => email),
  );
  console.log(
    "Demo asset tags:",
    assets.map(({ assetTag }) => assetTag),
  );

  if (protectedPersonCandidates.length > 0) {
    console.log(
      "Protected person candidates (will not be deleted):",
      protectedPersonCandidates.map(({ email }) => email),
    );
  }
  if (protectedAssetCandidates.length > 0) {
    console.log(
      "Protected asset candidates (will not be deleted):",
      protectedAssetCandidates.map(({ assetTag }) => assetTag),
    );
  }

  const assetIds = assets.map(({ id }) => id);
  const personIds = persons.map(({ id }) => id);
  const counts = await getCleanupCounts(assetIds, personIds);
  console.log("Planned cleanup:", counts);

  if (!apply) {
    console.log(
      "Dry run only. After reviewing the target and planned counts, run with --apply.",
    );
    return;
  }

  await assertNoUnexpectedRestrictReferences(assetIds, personIds);
  await applyCleanup(assetIds, personIds);
  console.log("Demo data cleanup completed successfully.");
}

main()
  .catch((error: unknown) => {
    console.error(
      "Demo data cleanup failed:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
