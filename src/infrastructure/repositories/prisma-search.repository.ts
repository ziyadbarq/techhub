/**
 * Prisma Search Repository Implementation
 *
 * Performs targeted, narrow-projection queries directly via PrismaClient
 * across requested entity types in parallel, enforcing soft-delete boundaries.
 */

import { injectable, inject } from "inversify";
import type { PrismaClient } from "@/generated/prisma/server";
import { DI_TOKENS } from "@/di/types";
import { formatDateInputValue } from "@/lib/utils/date-format";
import type {
  ISearchRepository,
  SearchOptions,
} from "@/core/repositories/search.repository.interface";
import {
  SearchResult,
  type SearchEntityType,
} from "@/core/domain/entities/search/search-result.entity";
import { createRepositoryLogger } from "./repository-logger";
import { buildTokenizedFieldWhere } from "./search-query.helper";

@injectable()
export class PrismaSearchRepository implements ISearchRepository {
  private readonly logger = createRepositoryLogger("SearchRepository");

  constructor(
    @inject(DI_TOKENS.PrismaClient)
    private readonly prisma: PrismaClient,
  ) {}

  async searchAll(
    query: string,
    options?: SearchOptions,
  ): Promise<SearchResult[]> {
    const timer = this.logger.startTimer();

    try {
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        return [];
      }

      const limit = options?.limit ?? 5;
      const requestedTypes = options?.entityTypes
        ? new Set<SearchEntityType>(options.entityTypes)
        : null;
      const shouldSearch = (type: SearchEntityType) =>
        requestedTypes === null || requestedTypes.has(type);

      const personWhere = buildTokenizedFieldWhere(trimmed, [
        "firstName",
        "lastName",
        "middleName",
        "email",
        "employeeId",
        "title",
      ]);

      const [
        assets,
        persons,
        vendors,
        configurationItems,
        contracts,
        licenseProducts,
        services,
        workflowRequests,
        kbArticles,
        intuneDevices,
        locations,
        orgUnits,
      ] = await Promise.all([
        // 1. Assets
        shouldSearch("asset")
          ? this.prisma.asset.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { assetTag: { contains: trimmed, mode: "insensitive" } },
                  { serialNumber: { contains: trimmed, mode: "insensitive" } },
                  { note: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                assetTag: true,
                serialNumber: true,
                note: true,
                assetCategoryId: true,
              },
              take: limit,
              orderBy: { assetTag: "asc" },
            })
          : Promise.resolve([]),

        // 2. Persons (tokenized multi-word search so "First Last" works)
        shouldSearch("person") && personWhere
          ? this.prisma.person.findMany({
              where: {
                deletedAt: null,
                ...personWhere,
              },
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                employeeId: true,
                title: true,
              },
              take: limit,
              orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
            })
          : Promise.resolve([]),

        // 3. Vendors
        shouldSearch("vendor")
          ? this.prisma.vendor.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  { code: { contains: trimmed, mode: "insensitive" } },
                  { legalName: { contains: trimmed, mode: "insensitive" } },
                  { email: { contains: trimmed, mode: "insensitive" } },
                  { description: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                name: true,
                code: true,
                email: true,
                website: true,
                vendorType: true,
              },
              take: limit,
              orderBy: { name: "asc" },
            })
          : Promise.resolve([]),

        // 4. Configuration Items
        shouldSearch("configuration-item")
          ? this.prisma.configurationItem.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  { ciKey: { contains: trimmed, mode: "insensitive" } },
                  { description: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                name: true,
                ciKey: true,
                criticality: true,
              },
              take: limit,
              orderBy: { name: "asc" },
            })
          : Promise.resolve([]),

        // 5. Contracts
        shouldSearch("contract")
          ? this.prisma.contract.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  {
                    contractNumber: { contains: trimmed, mode: "insensitive" },
                  },
                  { note: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                name: true,
                contractNumber: true,
                startDate: true,
                endDate: true,
              },
              take: limit,
              orderBy: { createdAt: "desc" },
            })
          : Promise.resolve([]),

        // 6. License Products
        shouldSearch("license-product")
          ? this.prisma.licenseProduct.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  { code: { contains: trimmed, mode: "insensitive" } },
                  { description: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                name: true,
                code: true,
                metricType: true,
              },
              take: limit,
              orderBy: { name: "asc" },
            })
          : Promise.resolve([]),

        // 7. Services
        shouldSearch("service")
          ? this.prisma.service.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  { description: { contains: trimmed, mode: "insensitive" } },
                  {
                    businessPurpose: { contains: trimmed, mode: "insensitive" },
                  },
                ],
              },
              select: {
                id: true,
                name: true,
                serviceType: true,
                currentStatus: true,
              },
              take: limit,
              orderBy: { name: "asc" },
            })
          : Promise.resolve([]),

        // 8. Workflow Requests
        shouldSearch("workflow-request")
          ? this.prisma.request.findMany({
              where: {
                ...(options?.workflowRequestRequesterId
                  ? { requesterId: options.workflowRequestRequesterId }
                  : {}),
                OR: [
                  {
                    referenceNumber: { contains: trimmed, mode: "insensitive" },
                  },
                  {
                    form: {
                      name: { contains: trimmed, mode: "insensitive" },
                    },
                  },
                  {
                    requester: {
                      name: { contains: trimmed, mode: "insensitive" },
                    },
                  },
                  {
                    requester: {
                      email: { contains: trimmed, mode: "insensitive" },
                    },
                  },
                ],
              },
              select: {
                id: true,
                referenceNumber: true,
                status: true,
                form: { select: { name: true } },
              },
              take: limit,
              orderBy: { updatedAt: "desc" },
            })
          : Promise.resolve([]),

        // 9. Knowledge Base Articles (published & non-archived)
        shouldSearch("kb-article")
          ? this.prisma.knowledgeArticle.findMany({
              where: {
                publishedVersion: { not: null },
                isArchived: false,
                OR: [
                  { title: { contains: trimmed, mode: "insensitive" } },
                  { summary: { contains: trimmed, mode: "insensitive" } },
                  { plainText: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                title: true,
                summary: true,
                category: true,
              },
              take: limit,
              orderBy: { updatedAt: "desc" },
            })
          : Promise.resolve([]),

        // 10. Intune Devices
        shouldSearch("intune-device")
          ? this.prisma.intuneDevice.findMany({
              where: {
                isActive: true,
                OR: [
                  { deviceName: { contains: trimmed, mode: "insensitive" } },
                  { serialNumber: { contains: trimmed, mode: "insensitive" } },
                  {
                    userPrincipalName: {
                      contains: trimmed,
                      mode: "insensitive",
                    },
                  },
                  {
                    userDisplayName: { contains: trimmed, mode: "insensitive" },
                  },
                  { model: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                deviceName: true,
                serialNumber: true,
                userDisplayName: true,
                operatingSystem: true,
              },
              take: limit,
              orderBy: { deviceName: "asc" },
            })
          : Promise.resolve([]),

        // 11. Locations
        shouldSearch("location")
          ? this.prisma.location.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  { code: { contains: trimmed, mode: "insensitive" } },
                  { city: { contains: trimmed, mode: "insensitive" } },
                  { country: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                name: true,
                code: true,
                city: true,
                country: true,
              },
              take: limit,
              orderBy: { name: "asc" },
            })
          : Promise.resolve([]),

        // 12. Organization Units
        shouldSearch("organization-unit")
          ? this.prisma.organizationUnit.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { name: { contains: trimmed, mode: "insensitive" } },
                  { code: { contains: trimmed, mode: "insensitive" } },
                  { description: { contains: trimmed, mode: "insensitive" } },
                ],
              },
              select: {
                id: true,
                name: true,
                code: true,
              },
              take: limit,
              orderBy: { name: "asc" },
            })
          : Promise.resolve([]),
      ]);

      const results: SearchResult[] = [];

      for (const asset of assets) {
        results.push(
          SearchResult.create({
            id: asset.id,
            entityType: "asset",
            title: asset.assetTag,
            subtitle: asset.serialNumber || "No serial number",
            metadata: {
              categoryId: asset.assetCategoryId,
              ...(asset.note && { note: asset.note.substring(0, 100) }),
            },
            url: `/assets/${encodeURIComponent(asset.assetTag)}`,
          }),
        );
      }

      for (const person of persons) {
        results.push(
          SearchResult.create({
            id: person.id,
            entityType: "person",
            title: `${person.firstName} ${person.lastName}`,
            subtitle: person.title
              ? `${person.title} · ${person.email}`
              : person.email,
            metadata: {
              ...(person.employeeId && { employeeId: person.employeeId }),
              ...(person.title && { title: person.title }),
            },
            url: `/persons/${person.id}`,
          }),
        );
      }

      for (const vendor of vendors) {
        results.push(
          SearchResult.create({
            id: vendor.id,
            entityType: "vendor",
            title: vendor.name,
            subtitle: vendor.code || vendor.email || vendor.website || "Vendor",
            metadata: {
              code: vendor.code,
              vendorType: vendor.vendorType,
            },
            url: `/vendors/${vendor.id}`,
          }),
        );
      }

      for (const ci of configurationItems) {
        results.push(
          SearchResult.create({
            id: ci.id,
            entityType: "configuration-item",
            title: ci.name,
            subtitle: ci.ciKey,
            metadata: ci.criticality ? { criticality: ci.criticality } : null,
            url: `/configuration-items?q=${encodeURIComponent(ci.ciKey ?? ci.name)}`,
          }),
        );
      }

      for (const contract of contracts) {
        results.push(
          SearchResult.create({
            id: contract.id,
            entityType: "contract",
            title: contract.name,
            subtitle: contract.contractNumber,
            metadata: {
              startDate: formatDateInputValue(contract.startDate),
              ...(contract.endDate && {
                endDate: formatDateInputValue(contract.endDate),
              }),
            },
            url: `/contracts/${contract.id}`,
          }),
        );
      }

      for (const lp of licenseProducts) {
        results.push(
          SearchResult.create({
            id: lp.id,
            entityType: "license-product",
            title: lp.name,
            subtitle: lp.code,
            metadata: { metricType: lp.metricType },
            url: `/license-products?q=${encodeURIComponent(lp.code)}`,
          }),
        );
      }

      for (const service of services) {
        results.push(
          SearchResult.create({
            id: service.id,
            entityType: "service",
            title: service.name,
            subtitle: `${service.serviceType} · ${service.currentStatus}`,
            metadata: { status: service.currentStatus },
            url: `/services/${service.id}`,
          }),
        );
      }

      for (const req of workflowRequests) {
        results.push(
          SearchResult.create({
            id: req.id,
            entityType: "workflow-request",
            title: req.referenceNumber,
            subtitle: `${req.form.name} · ${req.status}`,
            metadata: { status: req.status },
            url: `/workflows/requests/${req.id}`,
          }),
        );
      }

      for (const article of kbArticles) {
        results.push(
          SearchResult.create({
            id: article.id,
            entityType: "kb-article",
            title: article.title,
            subtitle: article.summary || article.category,
            metadata: { category: article.category },
            url: `/knowledge-base/${article.id}`,
          }),
        );
      }

      for (const device of intuneDevices) {
        results.push(
          SearchResult.create({
            id: device.id,
            entityType: "intune-device",
            title: device.deviceName,
            subtitle:
              [
                device.serialNumber,
                device.userDisplayName,
                device.operatingSystem,
              ]
                .filter(Boolean)
                .join(" · ") || null,
            metadata: device.operatingSystem
              ? { operatingSystem: device.operatingSystem }
              : null,
            url: `/intune/devices/${device.id}`,
          }),
        );
      }

      for (const location of locations) {
        results.push(
          SearchResult.create({
            id: location.id,
            entityType: "location",
            title: location.name,
            subtitle:
              [location.code, location.city, location.country]
                .filter(Boolean)
                .join(" · ") || null,
            metadata: { code: location.code },
            url: `/locations?q=${encodeURIComponent(location.code)}`,
          }),
        );
      }

      for (const ou of orgUnits) {
        results.push(
          SearchResult.create({
            id: ou.id,
            entityType: "organization-unit",
            title: ou.name,
            subtitle: ou.code,
            metadata: { code: ou.code },
            url: `/organization-units?q=${encodeURIComponent(ou.code)}`,
          }),
        );
      }

      this.logger.timed("searchAll", "Global search completed", timer(), {
        query: trimmed,
        resultCount: results.length,
        entityTypesQueried: requestedTypes ? [...requestedTypes] : "all",
      });

      return results;
    } catch (error) {
      this.logger.error("searchAll", "Failed to perform global search", error);
      throw error;
    }
  }
}
