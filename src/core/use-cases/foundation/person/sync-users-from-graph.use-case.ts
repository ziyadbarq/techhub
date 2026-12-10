/**
 * Sync Users from Microsoft Graph Use Case
 *
 * Orchestrates user synchronization from Microsoft Entra ID (Azure AD)
 * via Microsoft Graph API. Handles:
 * - Full sync of all users
 * - Manager relationship linking (2-pass)
 * - Deactivation of removed users
 *
 * Identity Strategy:
 * - Uses azureAdId (immutable GUID) as source of truth for matching
 * - Email can change (marriage, rebranding) but azureAdId never changes
 * - Persons without azureAdId are not affected by sync
 */

import { inject, injectable } from "inversify";
import { ValidationError } from "@/core/domain/errors/validation.error";
import { DI_TOKENS } from "@/di/types";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import { IMicrosoftGraphService } from "@/core/services/microsoft-graph.service.interface";
import type { IPersonRepository } from "@/core/repositories/person.repository.interface";
import type { IOrganizationUnitRepository } from "@/core/repositories/organization-unit.repository.interface";
import type { ILocationRepository } from "@/core/repositories/location.repository.interface";
import type { IRoleRepository } from "@/core/repositories/role-repository.interface";
import { Person } from "@/core/domain/entities/person.entity";
import { SETTING_KEYS } from "@/core/domain/value-objects/setting-keys";
import {
  evaluateEmployeeFilter,
  parseCsvSetting,
  type EmployeeFilterRules,
} from "@/core/domain/value-objects/graph-employee-filter";
import type {
  IGraphUserMapperService,
  SyncResult,
  TransformGraphUserOptions,
} from "@/core/services/graph-user-mapper.service.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import type { GraphUser } from "@/core/services/graph-user-mapper.service.interface";
import { LogExecution } from "@/lib/decorators";
import type { IIdGenerator } from "@/core/services/id-generator.service.interface";

/**
 * Options for the sync operation
 */
export interface SyncUsersOptions {
  /**
   * Default organization unit ID for new users
   * If not provided, uses the first org unit
   */
  defaultOrgUnitId?: string;

  /**
   * Include disabled accounts from Graph
   */
  includeDisabled?: boolean;

  /**
   * Include guest accounts from Graph
   */
  includeGuests?: boolean;

  /**
   * Skip manager linking pass
   * Useful for faster initial sync
   */
  skipManagerLinking?: boolean;

  /**
   * Deactivate users not found in Microsoft Graph
   * @default true
   */
  deactivateMissing?: boolean;

  /**
   * Dry run - don't actually make changes
   */
  dryRun?: boolean;

  /**
   * Limit sync to specific Azure AD user IDs
   * When provided, skips deactivation of missing users
   */
  targetAzureIds?: string[];

  /**
   * Progress callback for real-time updates
   * Called periodically during sync to report status
   */
  onProgress?: GraphSyncProgressCallback;
}

export type GraphSyncPhase =
  | "initializing"
  | "fetching-users"
  | "syncing-users"
  | "linking-managers"
  | "deactivating-removed"
  | "complete";

export interface GraphSyncProgress {
  phase: GraphSyncPhase;
  phaseLabel: string;
  currentIndex: number;
  totalItems: number;
  stats: {
    created: number;
    updated: number;
    excluded: number;
    deactivated: number;
    errors: number;
  };
  elapsedMs: number;
}

export type GraphSyncProgressCallback = (progress: GraphSyncProgress) => void;

@injectable()
export class SyncUsersFromGraphUseCase {
  private readonly logger: ILoggerService;

  constructor(
    @inject(DI_TOKENS.ILoggerService) logger: ILoggerService,
    @inject(DI_TOKENS.IPersonRepository)
    private readonly personRepository: IPersonRepository,
    @inject(DI_TOKENS.IOrganizationUnitRepository)
    private readonly orgUnitRepository: IOrganizationUnitRepository,
    @inject(DI_TOKENS.ILocationRepository)
    private readonly locationRepository: ILocationRepository,
    @inject(DI_TOKENS.IRoleRepository)
    private readonly roleRepository: IRoleRepository,
    @inject(IMicrosoftGraphService)
    private readonly graphService: IMicrosoftGraphService,
    @inject(DI_TOKENS.IGraphUserMapperService)
    private readonly graphUserMapper: IGraphUserMapperService,
    @inject(DI_TOKENS.IIdGenerator)
    private readonly idGenerator: IIdGenerator,
    @inject(DI_TOKENS.IConfigService)
    private readonly configService: IConfigService,
  ) {
    this.logger = logger.child({ useCase: "SyncUsersFromGraphUseCase" });
  }

  /**
   * Report progress to callback with batching
   * Only calls callback every N items or on phase changes
   */
  private reportProgress(
    callback: GraphSyncProgressCallback | undefined,
    phase: GraphSyncPhase,
    phaseLabel: string,
    currentIndex: number,
    totalItems: number,
    stats: GraphSyncProgress["stats"],
    startTime: number,
    lastReportedIndex: number,
    reportInterval = 10,
  ): number {
    if (!callback) return lastReportedIndex;

    // Report on phase start/end or every reportInterval items
    const isPhaseChange = currentIndex === 0 || currentIndex === totalItems;
    const shouldReport =
      isPhaseChange || currentIndex - lastReportedIndex >= reportInterval;

    if (!shouldReport) return lastReportedIndex;

    callback({
      phase,
      phaseLabel,
      currentIndex,
      totalItems,
      stats: { ...stats },
      elapsedMs: Date.now() - startTime,
    });

    return currentIndex;
  }

  /**
   * Execute user sync from Microsoft Graph
   */
  @LogExecution("graph.users.sync")
  async execute(options?: SyncUsersOptions): Promise<SyncResult> {
    const result: SyncResult = {
      created: 0,
      updated: 0,
      deactivated: 0,
      excluded: 0,
      errors: [],
    };

    const startTime = Date.now();
    const onProgress = options?.onProgress;
    const targetAzureIds = Array.from(
      new Set(
        (options?.targetAzureIds ?? [])
          .map((id) => id.trim())
          .filter((id) => id.length > 0),
      ),
    );
    const hasTargetAzureIds = targetAzureIds.length > 0;
    let lastReported = -1;

    // Helper to get stats for progress reporting
    const getStats = () => ({
      created: result.created,
      updated: result.updated,
      excluded: result.excluded,
      deactivated: result.deactivated,
      errors: result.errors.length,
    });

    this.logger.info("Starting user sync from Microsoft Graph", { options });

    try {
      // Report initializing phase
      this.reportProgress(
        onProgress,
        "initializing",
        "Building lookup maps...",
        0,
        1,
        getStats(),
        startTime,
        -1,
      );

      // Build transform options with org unit, location, and role maps
      const transformOptions = await this.buildTransformOptions(options);
      const [
        rawAutoExcludeWithoutDepartment,
        syncGroupId,
        requireLicense,
        requireMail,
        requireFullName,
        requireOrgSignal,
        rawExcludedPrefixes,
        rawAllowedDomains,
        rawAllowedEmployeeTypes,
      ] = await Promise.all([
        this.configService.getBoolean(
          SETTING_KEYS.PERSON_AUTO_EXCLUDE_WITHOUT_DEPARTMENT,
        ),
        this.configService.get?.(SETTING_KEYS.GRAPH_SYNC_GROUP_ID),
        this.configService.getBoolean(SETTING_KEYS.GRAPH_SYNC_REQUIRE_LICENSE),
        this.configService.getBoolean(SETTING_KEYS.GRAPH_SYNC_REQUIRE_MAIL),
        this.configService.getBoolean(
          SETTING_KEYS.GRAPH_SYNC_REQUIRE_FULL_NAME,
        ),
        this.configService.getBoolean(
          SETTING_KEYS.GRAPH_SYNC_REQUIRE_ORG_SIGNAL,
        ),
        this.configService.get?.(SETTING_KEYS.GRAPH_SYNC_EXCLUDED_PREFIXES),
        this.configService.get?.(SETTING_KEYS.GRAPH_SYNC_ALLOWED_DOMAINS),
        this.configService.get?.(
          SETTING_KEYS.GRAPH_SYNC_ALLOWED_EMPLOYEE_TYPES,
        ),
      ]);

      const autoExcludeWithoutDepartment =
        rawAutoExcludeWithoutDepartment ?? true;

      const employeeFilterRules: EmployeeFilterRules = {
        includeGuests: options?.includeGuests ?? false,
        includeDisabled: options?.includeDisabled ?? false,
        requireLicense: requireLicense ?? false,
        requireMail: requireMail ?? false,
        requireFullName: requireFullName ?? false,
        requireOrgSignal: requireOrgSignal ?? false,
        excludedPrefixes: parseCsvSetting(rawExcludedPrefixes),
        allowedDomains: parseCsvSetting(rawAllowedDomains),
        allowedEmployeeTypes: parseCsvSetting(rawAllowedEmployeeTypes),
      };

      this.reportProgress(
        onProgress,
        "initializing",
        "Lookup maps ready",
        1,
        1,
        getStats(),
        startTime,
        0,
      );

      // Pass 1: Fetch users from Graph
      this.logger.info("Pass 1: Fetching users from Microsoft Graph", {
        targetAzureIds: hasTargetAzureIds ? targetAzureIds : undefined,
      });
      this.reportProgress(
        onProgress,
        "fetching-users",
        "Fetching users from Microsoft Graph...",
        0,
        1,
        getStats(),
        startTime,
        -1,
      );

      let graphUsers: GraphUser[] = [];

      if (hasTargetAzureIds) {
        const fetchResults = await Promise.all(
          targetAzureIds.map(async (azureAdId) => {
            try {
              const user = await this.graphService.fetchUser(azureAdId);
              if (!user) {
                result.errors.push({
                  azureAdId,
                  error: "User not found in Microsoft Graph",
                });
              }
              return user;
            } catch (error) {
              result.errors.push({
                azureAdId,
                error:
                  error instanceof Error ? error.message : String(error ?? ""),
              });
              this.logger.warn("Failed to fetch user from Graph", {
                azureAdId,
                error: error instanceof Error ? error.message : String(error),
              });
              return null;
            }
          }),
        );

        graphUsers = fetchResults.filter(
          (user): user is GraphUser =>
            !!user &&
            (options?.includeGuests
              ? true
              : this.graphUserMapper.isInternalUser(user)),
        );
      } else {
        graphUsers = await this.graphService.fetchAllUsers({
          includeDisabled: options?.includeDisabled,
          includeGuests: options?.includeGuests,
          groupId: syncGroupId?.trim() || undefined,
        });
      }

      // Filter non-employee accounts on full tenant/group syncs and record exclusion breakdown
      if (!hasTargetAzureIds && graphUsers.length > 0) {
        const exclusionBreakdown: Record<string, number> = {};
        const excludedSamples: NonNullable<SyncResult["excludedSamples"]> = [];
        const samplesPerReason = new Map<string, number>();
        const eligibleUsers: GraphUser[] = [];

        for (const user of graphUsers) {
          const decision = evaluateEmployeeFilter(user, employeeFilterRules);
          if (decision.included) {
            eligibleUsers.push(user);
          } else {
            result.excluded++;
            exclusionBreakdown[decision.reason] =
              (exclusionBreakdown[decision.reason] ?? 0) + 1;
            const sampleCount = samplesPerReason.get(decision.reason) ?? 0;
            if (sampleCount < 5) {
              samplesPerReason.set(decision.reason, sampleCount + 1);
              excludedSamples.push({
                reason: decision.reason,
                azureAdId: user.id,
                displayName: user.displayName,
                email: user.mail ?? user.userPrincipalName,
              });
            }
          }
        }

        if (Object.keys(exclusionBreakdown).length > 0) {
          result.exclusionBreakdown = exclusionBreakdown;
          result.excludedSamples = excludedSamples;
          this.logger.info("Filtered non-employee accounts from Graph sync", {
            fetched: graphUsers.length,
            eligible: eligibleUsers.length,
            excluded: result.excluded,
            exclusionBreakdown,
          });
        }

        graphUsers = eligibleUsers;
      }

      if (graphUsers.length === 0) {
        this.logger.warn("No Graph users available to sync", {
          targetAzureIds,
        });
        if (result.errors.length === 0) {
          result.errors.push({
            azureAdId: hasTargetAzureIds ? targetAzureIds[0] : "",
            error:
              "No eligible Graph users were returned; no changes were made",
          });
        }
        return result;
      }

      this.logger.info("Fetched users from Graph", {
        count: graphUsers.length,
      });

      this.reportProgress(
        onProgress,
        "fetching-users",
        `Fetched ${graphUsers.length} users from Microsoft Graph`,
        1,
        1,
        getStats(),
        startTime,
        0,
      );

      // Reset for syncing phase
      lastReported = -1;
      const totalUsers = graphUsers.length;

      // Process each user
      for (let i = 0; i < graphUsers.length; i++) {
        const graphUser = graphUsers[i];

        // Report progress (batched every 10 users)
        lastReported = this.reportProgress(
          onProgress,
          "syncing-users",
          `Syncing users [${i + 1}/${totalUsers}]`,
          i + 1,
          totalUsers,
          getStats(),
          startTime,
          lastReported,
        );

        try {
          // Transform Graph user to Person data with automatic org unit, location, and role assignment
          const personData = this.graphUserMapper.transformGraphUserToPerson(
            graphUser as GraphUser,
            transformOptions,
          );

          // Find existing person by azureAdId (NOT by email!)
          let existingPerson = await this.personRepository.findByAzureAdId(
            personData.azureAdId,
          );

          // A person who existed before the sync (imported or entered by
          // hand) has no azureAdId yet: adopt them by email instead of
          // creating a duplicate the unique email would refuse. Never one
          // already linked to another Entra account.
          if (!existingPerson && personData.email) {
            const byEmail =
              (await this.personRepository.findByEmail(personData.email)) ??
              (await this.personRepository.findByEmail(
                personData.email.toLowerCase(),
              ));
            if (byEmail && !byEmail.azureAdId) {
              if (!options?.dryRun) byEmail.linkToEntra(personData.azureAdId);
              existingPerson = byEmail;
              result.linked = (result.linked ?? 0) + 1;
              this.logger.info("Linked existing person to Entra by email", {
                personId: byEmail.id,
                azureAdId: personData.azureAdId,
              });
            }
          }

          if (
            options?.dryRun &&
            autoExcludeWithoutDepartment &&
            !personData.department?.trim() &&
            !existingPerson?.isExcluded
          ) {
            result.excluded++;
          }

          if (existingPerson) {
            // Update existing person (including email, org unit, location which may change)
            if (!options?.dryRun) {
              existingPerson.update({
                firstName: personData.firstName,
                lastName: personData.lastName,
                email: personData.email, // Email CAN change!
                phone: personData.phone,
                mobile: personData.mobile,
                employeeId: personData.employeeId,
                title: personData.title,
                department: personData.department,
                office: personData.office,
                isActive:
                  !hasTargetAzureIds && !personData.isActive
                    ? existingPerson.isActive
                    : personData.isActive,
                hireDate: personData.hireDate,
                // Update org unit based on department mapping
                orgUnitId: personData.orgUnitId,
                // Update location based on office mapping
                locationId: personData.locationId,
              });

              const hasDepartment = !!personData.department?.trim();
              const shouldExclude =
                autoExcludeWithoutDepartment && !hasDepartment;
              if (shouldExclude && !existingPerson.isExcluded) {
                existingPerson.exclude();
                existingPerson.update({
                  metadata: {
                    ...existingPerson.metadata,
                    graphAutoExcluded: true,
                  },
                });
                result.excluded++;
                this.logger.debug("Auto-excluding user without department", {
                  azureAdId: personData.azureAdId,
                  email: personData.email,
                });
              } else if (
                !shouldExclude &&
                existingPerson.isExcluded &&
                existingPerson.metadata?.graphAutoExcluded === true
              ) {
                existingPerson.include();
                const metadata = { ...existingPerson.metadata };
                delete metadata.graphAutoExcluded;
                existingPerson.update({ metadata });
                this.logger.debug(
                  autoExcludeWithoutDepartment
                    ? "Auto-including user with department"
                    : "Including user because department-based exclusion is disabled",
                  {
                    azureAdId: personData.azureAdId,
                    email: personData.email,
                    department: personData.department,
                  },
                );
              }

              await this.personRepository.update(existingPerson, {
                syncLinkedUserEmail: true,
              });
            }
            result.updated++;
          } else {
            // Create new person
            if (!options?.dryRun) {
              const newPerson = Person.create({
                azureAdId: personData.azureAdId,
                firstName: personData.firstName,
                lastName: personData.lastName,
                email: personData.email,
                phone: personData.phone,
                mobile: personData.mobile,
                employeeId: personData.employeeId,
                title: personData.title,
                department: personData.department,
                office: personData.office,
                hireDate: personData.hireDate,
                orgUnitId: personData.orgUnitId,
                locationId: personData.locationId,
              });
              if (!personData.isActive) {
                newPerson.deactivate();
              }

              const hasDepartment = !!personData.department?.trim();
              if (autoExcludeWithoutDepartment && !hasDepartment) {
                newPerson.exclude();
                newPerson.update({ metadata: { graphAutoExcluded: true } });
                result.excluded++;
                this.logger.debug(
                  "Auto-excluding new user without department",
                  {
                    azureAdId: personData.azureAdId,
                    email: personData.email,
                  },
                );
              }

              await this.personRepository.create(newPerson);
            }
            result.created++;
          }
        } catch (error) {
          result.errors.push({
            azureAdId: graphUser.id,
            email: graphUser.mail || graphUser.userPrincipalName,
            error: error instanceof Error ? error.message : String(error),
          });
          this.logger.warn("Failed to sync user", {
            azureAdId: graphUser.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      // Reconcile account status before choosing eligible managers.
      if (
        !hasTargetAzureIds &&
        (options?.deactivateMissing !== false || options?.includeDisabled)
      ) {
        this.logger.info("Pass 2: Deactivating removed users");
        this.reportProgress(
          onProgress,
          "deactivating-removed",
          "Checking for removed users...",
          0,
          1,
          getStats(),
          startTime,
          -1,
        );

        const deactivatedCount = await this.deactivateRemovedUsers(
          graphUsers,
          result,
          options?.deactivateMissing !== false,
          options?.dryRun,
        );
        result.deactivated = deactivatedCount;

        this.reportProgress(
          onProgress,
          "deactivating-removed",
          `Deactivated ${deactivatedCount} removed users`,
          1,
          1,
          getStats(),
          startTime,
          0,
        );
      }

      if (!options?.skipManagerLinking) {
        this.logger.info("Pass 3: Linking managers");
        this.reportProgress(
          onProgress,
          "linking-managers",
          "Linking manager relationships...",
          0,
          totalUsers,
          getStats(),
          startTime,
          -1,
        );

        await this.linkManagers(
          graphUsers.map((u) => u.id),
          result,
          options?.dryRun,
          onProgress,
          startTime,
          getStats,
        );

        this.reportProgress(
          onProgress,
          "linking-managers",
          "Manager relationships linked",
          totalUsers,
          totalUsers,
          getStats(),
          startTime,
          0,
        );
      }

      // Report completion
      this.reportProgress(
        onProgress,
        "complete",
        "Sync complete",
        1,
        1,
        getStats(),
        startTime,
        0,
      );

      this.logger.info("User sync completed", {
        created: result.created,
        updated: result.updated,
        deactivated: result.deactivated,
        excluded: result.excluded,
        errors: result.errors.length,
      });
      return result;
    } catch (error) {
      this.logger.error(
        "User sync failed",
        error instanceof Error ? error : new Error(String(error)),
      );
      throw error;
    }
  }

  /**
   * Build transform options: maps for org units, locations, and roles
   */
  private async buildTransformOptions(
    options?: SyncUsersOptions,
  ): Promise<TransformGraphUserOptions> {
    // Get all org units and build code → ID map
    const allOrgUnits = await this.orgUnitRepository.findAll();
    if (allOrgUnits.length === 0) {
      throw new ValidationError(
        "No organization units found. Please create at least one organization unit before syncing.",
      );
    }

    const orgUnitCodeToIdMap = new Map<string, string>();
    let defaultOrgUnitId = options?.defaultOrgUnitId;

    for (const orgUnit of allOrgUnits) {
      if (orgUnit.code) {
        orgUnitCodeToIdMap.set(orgUnit.code, orgUnit.id);
      }
    }

    // Use UNASSIGNED org unit as fallback for unmapped departments
    if (!defaultOrgUnitId) {
      const unassignedId = orgUnitCodeToIdMap.get("UNASSIGNED");
      if (unassignedId) {
        defaultOrgUnitId = unassignedId;
      } else {
        // Final fallback: use first org unit if UNASSIGNED doesn't exist
        defaultOrgUnitId = allOrgUnits[0]?.id;
      }
    }

    this.logger.info("Built org unit code to ID map", {
      orgUnitCount: orgUnitCodeToIdMap.size,
      codes: Array.from(orgUnitCodeToIdMap.keys()),
    });

    // Get all locations and build code → ID map
    const allLocations = await this.locationRepository.findAll();
    const locationCodeToIdMap = new Map<string, string>();

    for (const location of allLocations) {
      if (location.code) {
        locationCodeToIdMap.set(location.code, location.id);
      }
    }

    this.logger.info("Built location code to ID map", {
      locationCount: locationCodeToIdMap.size,
      codes: Array.from(locationCodeToIdMap.keys()),
    });

    // Build role map: roleName → roleId
    const roleMap = new Map<string, string>();
    const allRoles = await this.roleRepository.findAll({
      includeInactive: false,
    });

    if (allRoles.length === 0) {
      throw new ValidationError(
        "No roles found. Please create at least one role before syncing.",
      );
    }

    for (const role of allRoles) {
      roleMap.set(role.name, role.id);
    }

    this.logger.info("Built role map for automatic assignment", {
      roleCount: roleMap.size,
      roles: Array.from(roleMap.keys()),
    });

    return {
      defaultOrgUnitId: defaultOrgUnitId!,
      roleMap,
      orgUnitCodeToIdMap,
      locationCodeToIdMap,
    };
  }

  /**
   * Link managers using Azure AD IDs
   */
  private async linkManagers(
    graphUserIds: string[],
    result: SyncResult,
    dryRun?: boolean,
    onProgress?: GraphSyncProgressCallback,
    startTime?: number,
    getStats?: () => GraphSyncProgress["stats"],
  ): Promise<void> {
    const managerMap = await this.graphService.fetchAllManagers(graphUserIds);

    let linkedCount = 0;
    let lastReported = -1;
    const totalManagers = managerMap.size;
    let currentIndex = 0;

    for (const [userAzureId, managerResult] of managerMap) {
      currentIndex++;

      // Report progress every 20 manager links
      if (onProgress && startTime && getStats) {
        lastReported = this.reportProgress(
          onProgress,
          "linking-managers",
          `Linking managers [${currentIndex}/${totalManagers}]`,
          currentIndex,
          totalManagers,
          getStats(),
          startTime,
          lastReported,
          20,
        );
      }

      try {
        if (managerResult.error) {
          result.errors.push({
            azureAdId: userAzureId,
            error: `Manager lookup failed: ${managerResult.error}`,
          });
          continue;
        }
        // Find both person and manager by their Azure AD IDs
        const person = await this.personRepository.findByAzureAdId(userAzureId);
        const manager = managerResult.managerId
          ? await this.personRepository.findByAzureAdId(managerResult.managerId)
          : null;

        const validManager =
          manager &&
          manager.id !== person?.id &&
          manager.isActive &&
          !manager.isExcluded
            ? manager
            : null;
        const managerWillBeCreated =
          dryRun &&
          managerResult.managerId &&
          !manager &&
          graphUserIds.includes(managerResult.managerId);
        if (managerResult.managerId && !validManager && !managerWillBeCreated) {
          result.errors.push({
            azureAdId: userAzureId,
            error:
              "Directory manager is missing, inactive, excluded, or self-referential",
          });
        }
        const managerId = validManager?.id ?? null;
        if (person && person.managerId !== managerId) {
          if (!dryRun) {
            await this.personRepository.updateManager(person.id, managerId);
          }
          linkedCount++;
        }
      } catch (error) {
        this.logger.warn("Failed to link manager", {
          userAzureId,
          managerAzureId: managerResult.managerId,
          error: error instanceof Error ? error.message : String(error),
        });
        result.errors.push({
          azureAdId: userAzureId,
          error: `Manager linking failed: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }

    this.logger.info("Manager linking completed", { linkedCount });
  }

  /**
   * Deactivate persons no longer in Graph
   */
  private async deactivateRemovedUsers(
    graphUsers: GraphUser[],
    result: SyncResult,
    checkMissing: boolean,
    dryRun?: boolean,
  ): Promise<number> {
    const graphById = new Map(graphUsers.map((user) => [user.id, user]));

    // Get all persons that have been synced from Graph (have azureAdId)
    const syncedPersons = await this.personRepository.findAllWithAzureAdId();

    const candidates: Person[] = [];
    for (const person of syncedPersons) {
      if (!person.azureAdId || !person.isActive) continue;
      const current = graphById.get(person.azureAdId);
      if (current) {
        if (!current.accountEnabled) candidates.push(person);
        continue;
      }
      if (!checkMissing) continue;
      try {
        const directoryUser = await this.graphService.fetchUser(
          person.azureAdId,
        );
        if (!directoryUser || !directoryUser.accountEnabled) {
          candidates.push(person);
        }
      } catch (error) {
        result.errors.push({
          azureAdId: person.azureAdId,
          error: `Could not verify missing user: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }

    const activeCount = syncedPersons.filter(
      (person) => person.isActive,
    ).length;
    if (candidates.length > 10 && candidates.length > activeCount * 0.1) {
      result.errors.push({
        azureAdId: "",
        error: `Deactivation blocked: ${candidates.length} of ${activeCount} active synced people exceed the safety threshold`,
      });
      this.logger.warn("Mass deactivation blocked", {
        candidates: candidates.length,
        activeCount,
      });
      return 0;
    }

    for (const person of candidates) {
      if (!dryRun) {
        person.update({ isActive: false });
        await this.personRepository.update(person);
      }
    }

    this.logger.info("Deactivation completed", {
      deactivatedCount: candidates.length,
    });
    return candidates.length;
  }
}
