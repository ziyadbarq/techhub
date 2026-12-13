/**
 * Check System Health Use Case
 * Verifies that all system requirements are met
 */

import { injectable, inject, optional } from "inversify";
import { DI_TOKENS } from "@/di/types";
import type { ISystemSetupRepository } from "@/core/repositories/system-setup-repository.interface";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { ILoggerService } from "@/core/services";
import type { IConfigService } from "@/core/services/config.service.interface";
import type { IMicrosoftGraphService } from "@/core/services/microsoft-graph.service.interface";
import type { IEmailService } from "@/core/services/email.service.interface";
import type { SystemHealthCheckDto } from "@/core/dtos/system-setup.dto";
import { QUEUE_NAMES } from "@/core/domain/jobs/job-names";
import { LogExecution } from "@/lib/decorators";
import type { IStorageHealthService } from "@/core/services/storage-health.service.interface";
import { checkCoreHealth } from "./check-core-health";

type ConfigReadiness = {
  configured: boolean;
  message?: string;
  missingKeys: string[];
  placeholderKeys: string[];
};

const PLACEHOLDER_PATTERNS = [
  /^your[-_]/i,
  /^change[-_]me/i,
  /^example$/i,
  /^placeholder$/i,
  /yourdomain\.com/i,
];

function isPlaceholderValue(value: string): boolean {
  const normalized = value.trim().replace(/^["']|["']$/g, "");
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(normalized));
}

async function getConfigReadiness(
  configService: IConfigService,
  keys: string[],
): Promise<ConfigReadiness> {
  const values = await Promise.all(
    keys.map(async (key) => [key, await configService.get(key)] as const),
  );
  const missingKeys = values
    .filter(([, value]) => !value?.trim())
    .map(([key]) => key);
  const placeholderKeys = values
    .filter(([, value]) => value !== undefined && isPlaceholderValue(value))
    .map(([key]) => key);

  const invalidKeys = [...missingKeys, ...placeholderKeys];

  return {
    configured: invalidKeys.length === 0,
    missingKeys,
    placeholderKeys,
    message:
      invalidKeys.length > 0
        ? `Not configured (optional). Set ${invalidKeys.join(", ")} to real values to enable this integration.`
        : undefined,
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function stripProviderNoise(message: string): string {
  return message
    .replace(/\s*Trace ID:\s*[\w-]+/gi, "")
    .replace(/\s*Correlation ID:\s*[\w-]+/gi, "")
    .replace(/\s*Timestamp:\s*[\dT:.+-]+Z?/gi, "")
    .replace(/\s*Error\(s\):\s*\d+\s*-\s*/gi, "")
    .replace(/\s*Description:\s*/gi, "")
    .replace(/\s+-\s+-\s*/g, " - ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function toIntegrationErrorMessage(error: unknown, integrationName: string) {
  const rawMessage = getErrorMessage(error, `${integrationName} check failed`);
  const message = stripProviderNoise(rawMessage);

  if (/AADSTS900023/i.test(message) || /tenant identifier/i.test(message)) {
    return `${integrationName} is configured with an invalid Microsoft tenant. Use a real tenant ID or verified tenant domain.`;
  }

  if (/invalid_client/i.test(message)) {
    return `${integrationName} credentials were rejected. Verify the client ID and client secret.`;
  }

  if (/unauthorized_client|admin consent|consent_required/i.test(message)) {
    return `${integrationName} is missing required Microsoft Graph permissions or admin consent.`;
  }

  if (/\b403\b|Forbidden/i.test(message)) {
    return `${integrationName} permission denied by Microsoft Graph. Verify API permissions and admin consent.`;
  }

  if (/\b401\b|Unauthorized/i.test(message)) {
    return `${integrationName} authentication failed. Verify the tenant, client ID, and client secret.`;
  }

  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network|fetch failed/i.test(message)) {
    return `${integrationName} could not reach Microsoft Graph. Check network connectivity and proxy/firewall settings.`;
  }

  if (/Missing .*configuration|Required environment variables/i.test(message)) {
    return `${integrationName} is not fully configured. Add the required settings before enabling this integration.`;
  }

  return message || `${integrationName} check failed`;
}

interface IntegrationProbe {
  configured: boolean;
  connected: boolean;
  error?: string;
  responseTimeMs?: number;
}

@injectable()
export class CheckSystemHealthUseCase {
  constructor(
    @inject(DI_TOKENS.ISystemSetupRepository)
    private readonly systemSetupRepository: ISystemSetupRepository,
    @inject(DI_TOKENS.IJobQueueService)
    private readonly jobQueueService: IJobQueueService,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
    @inject(DI_TOKENS.IMicrosoftGraphService)
    @optional()
    private readonly graphService: IMicrosoftGraphService | null,
    @inject(DI_TOKENS.IEmailService)
    @optional()
    private readonly emailService: IEmailService | null,
    @inject(DI_TOKENS.IConfigService)
    private readonly configService: IConfigService,
    @inject(DI_TOKENS.IStorageHealthService)
    private readonly storageHealthService: IStorageHealthService,
  ) {}

  private getBuildInfo() {
    const projectUrl = process.env.PROJECT_URL || undefined;
    const gitCommitFull = process.env.GIT_COMMIT_FULL ?? process.env.GIT_COMMIT;
    const pipelineId = process.env.PIPELINE_ID ?? "local";
    const jobId = process.env.GITLAB_JOB_ID ?? "local";

    return {
      version: process.env.APP_VERSION ?? "dev",
      gitCommit: process.env.GIT_COMMIT ?? "local",
      gitCommitFull: gitCommitFull ?? "local",
      gitRef: process.env.GIT_REF ?? "local",
      buildDate: process.env.BUILD_DATE ?? "unknown",
      imageTag: process.env.IMAGE_TAG ?? "local",
      pipelineId,
      pipelineUrl:
        process.env.PIPELINE_URL ||
        (projectUrl && pipelineId !== "local"
          ? `${projectUrl}/-/pipelines/${pipelineId}`
          : undefined),
      jobId,
      jobUrl:
        process.env.GITLAB_JOB_URL ||
        (projectUrl && jobId !== "local"
          ? `${projectUrl}/-/jobs/${jobId}`
          : undefined),
      projectUrl,
    };
  }

  private async probeIntune(): Promise<IntegrationProbe> {
    let configured = false;
    let connected = false;
    let error: string | undefined;
    let responseTimeMs: number | undefined;
    try {
      const readiness = await getConfigReadiness(this.configService, [
        "AZURE_TENANT_ID",
        "AZURE_CLIENT_ID",
        "AZURE_CLIENT_SECRET",
      ]);
      configured = readiness.configured;
      error = readiness.message;

      if (readiness.configured && !this.graphService) {
        error =
          "Microsoft Graph integration service is not loaded in this runtime.";
      }

      if (readiness.configured && this.graphService) {
        const start = performance.now();
        connected = await this.graphService.testIntuneConnection();
        responseTimeMs = Math.round(performance.now() - start);

        if (!connected) {
          error =
            "Intune is configured, but the connectivity check did not succeed.";
        }
      }
    } catch (caught) {
      error = toIntegrationErrorMessage(caught, "Intune");
    }
    return { configured, connected, error, responseTimeMs };
  }

  private async probeEmail(): Promise<IntegrationProbe> {
    let configured = false;
    let connected = false;
    let error: string | undefined;
    let responseTimeMs: number | undefined;
    try {
      const readiness = await getConfigReadiness(this.configService, [
        "AZURE_EMAIL_TENANT_ID",
        "AZURE_EMAIL_CLIENT_ID",
        "AZURE_EMAIL_CLIENT_SECRET",
        "AZURE_EMAIL_FROM",
      ]);
      configured = readiness.configured;
      error = readiness.message;

      if (readiness.configured && !this.emailService) {
        error = "Email integration service is not loaded in this runtime.";
      }

      if (readiness.configured && this.emailService) {
        const start = performance.now();
        connected = await this.emailService.testConnection();
        responseTimeMs = Math.round(performance.now() - start);
      }
    } catch (caught) {
      error = toIntegrationErrorMessage(caught, "Email");
    }
    return { configured, connected, error, responseTimeMs };
  }

  @LogExecution("system.health.check")
  async execute(): Promise<SystemHealthCheckDto> {
    this.logger.debug("System health check started");

    const core = await checkCoreHealth(
      this.systemSetupRepository,
      this.storageHealthService,
    );

    // Check seed status using foundational/config records
    let seedStatus = {
      organizationUnits: 0,
      locations: 0,
      vendors: 0,
      featureFlags: 0,
      services: 0,
    };
    try {
      seedStatus = await this.systemSetupRepository.getSeedStatus();
    } catch (_error) {
      // Ignore seed status errors - runtime health should still be reported
    }

    const seedingInitialized =
      seedStatus.featureFlags > 0 && seedStatus.organizationUnits > 0;

    // Check worker status across all configured queues
    const allQueueNames = Object.values(QUEUE_NAMES);
    let allWorkersActive = false;
    let activeQueueCount = 0;
    let missingWorkerQueues: string[] = [];
    let workerError: string | undefined;
    try {
      const results = await Promise.all(
        allQueueNames.map(async (queueName) => ({
          queueName,
          active: await this.jobQueueService.hasActiveWorkers(queueName),
        })),
      );
      activeQueueCount = results.filter((r) => r.active).length;
      missingWorkerQueues = results
        .filter((r) => !r.active)
        .map((r) => r.queueName);
      allWorkersActive = missingWorkerQueues.length === 0;
    } catch (error) {
      workerError =
        error instanceof Error ? error.message : "Unknown worker error";
    }

    // Check Microsoft SSO connection (Better Auth uses MICROSOFT_* credentials)
    let msGraphSSOConfigured = false;
    let msGraphSSOConnected = false;
    let msGraphSSOError: string | undefined;
    let msGraphSSOResponseTime: number | undefined;
    try {
      const readiness = await getConfigReadiness(this.configService, [
        "MICROSOFT_CLIENT_ID",
        "MICROSOFT_CLIENT_SECRET",
      ]);

      // Better Auth falls back to "common" when tenant ID is not configured.
      // Treat client credentials as the real readiness signal here.
      msGraphSSOConfigured = readiness.configured;
      msGraphSSOError = readiness.message;

      // There is no dedicated server-side SSO probe today. Once credentials
      // are present, Better Auth can initialize successfully on restart.
      msGraphSSOConnected = readiness.configured;
    } catch (error) {
      msGraphSSOError = toIntegrationErrorMessage(error, "Microsoft Graph SSO");
    }

    // Intune and Email probes run concurrently: each can wait for its Graph
    // timeout, and running them back to back doubles the wait when the
    // network path to Microsoft is blocked.
    const [intune, email] = await Promise.all([
      this.probeIntune(),
      this.probeEmail(),
    ]);
    const {
      configured: intuneConfigured,
      connected: intuneConnected,
      error: intuneError,
      responseTimeMs: intuneResponseTime,
    } = intune;
    const {
      configured: emailConfigured,
      connected: emailConnected,
      error: emailError,
      responseTimeMs: emailResponseTime,
    } = email;

    // Core services health (deployment gate - excludes worker)
    const coreServicesHealthy = core.coreServicesHealthy;

    // Overall health (includes worker for monitoring/alerts)
    const overall = coreServicesHealthy && allWorkersActive;

    const integrationsHealthy =
      (!msGraphSSOConfigured || msGraphSSOConnected) &&
      (!intuneConfigured || intuneConnected) &&
      (!emailConfigured || emailConnected);

    this.logger.debug("System health check summary", {
      databaseConnected: core.database.connected,
      redisConnected: core.redis.connected,
      environmentValid: core.environment.valid,
      migrationsApplied: core.migrations.applied,
      pendingMigrationsCount: core.migrations.pending,
      seedingInitialized,
      seedStatus,
      allWorkersActive,
      activeQueueCount,
      missingWorkerQueues,
      coreServicesHealthy,
      integrationsHealthy,
      overall,
    });

    return {
      ...core,
      seeding: {
        initialized: seedingInitialized,
        organizationUnits: seedStatus.organizationUnits,
        locations: seedStatus.locations,
        vendors: seedStatus.vendors,
        featureFlags: seedStatus.featureFlags,
        services: seedStatus.services,
      },
      worker: {
        active: allWorkersActive,
        queue: `${activeQueueCount}/${allQueueNames.length} queues`,
        error: workerError,
        message: allWorkersActive
          ? `All ${allQueueNames.length} worker queues connected`
          : workerError
            ? `Worker check failed: ${workerError}`
            : `Missing active workers on: ${missingWorkerQueues.join(", ")}. Start with: npm run worker:start`,
      },
      msGraphSSO: {
        configured: msGraphSSOConfigured,
        connected: msGraphSSOConnected,
        error: msGraphSSOError,
        message: !msGraphSSOConfigured
          ? (msGraphSSOError ?? "Not configured (optional)")
          : msGraphSSOConnected
            ? "Configured (no active connectivity probe available)"
            : msGraphSSOError
              ? `Connection failed: ${msGraphSSOError}`
              : "Configured, but the Graph connectivity check did not succeed",
        responseTimeMs: msGraphSSOResponseTime,
      },
      intune: {
        configured: intuneConfigured,
        connected: intuneConnected,
        error: intuneError,
        message: !intuneConfigured
          ? (intuneError ?? "Not configured (optional)")
          : intuneConnected
            ? "Connected"
            : intuneError
              ? `Connection failed: ${intuneError}`
              : "Configured, but the Intune connectivity check did not succeed",
        responseTimeMs: intuneResponseTime,
      },
      email: {
        configured: emailConfigured,
        connected: emailConnected,
        error: emailError,
        message: !emailConfigured
          ? (emailError ?? "Not configured (optional)")
          : emailConnected
            ? "Connected"
            : emailError
              ? `Connection failed: ${emailError}`
              : "Not connected",
        responseTimeMs: emailResponseTime,
      },
      buildInfo: this.getBuildInfo(),
      overall,
      coreServicesHealthy,
      integrationsHealthy,
    };
  }
}
