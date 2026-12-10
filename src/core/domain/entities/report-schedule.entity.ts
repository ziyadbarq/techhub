/**
 * Report Schedule Entity
 *
 * Domain entity for scheduled report email deliveries.
 */

import type { IIdGenerator } from "@/core/services/id-generator.service.interface";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- Pure Intl timezone helpers used for next-send schedule calculation
import {
  DEFAULT_TIMEZONE,
  getZonedDateParts,
  zonedDateTimeToUtc,
} from "@/lib/utils/date-format";

export interface ReportScheduleProps {
  id: string;
  reportId: string;
  name: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY";
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  hour: number;
  minute: number;
  timezone: string;
  recipients: string[];
  filters: Record<string, unknown> | null;
  format: "PDF" | "CSV" | "XLSX";
  isActive: boolean;
  lastSentAt: Date | null;
  nextSendAt: Date | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReportScheduleInput {
  reportId: string;
  name: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY";
  dayOfWeek?: number;
  dayOfMonth?: number;
  hour?: number;
  minute?: number;
  timezone?: string;
  recipients: string[];
  filters?: Record<string, unknown>;
  format?: "PDF" | "CSV" | "XLSX";
  createdById: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 10;

export class ReportScheduleEntity {
  private constructor(private props: ReportScheduleProps) {}

  // Getters
  get id() {
    return this.props.id;
  }
  get reportId() {
    return this.props.reportId;
  }
  get name() {
    return this.props.name;
  }
  get frequency() {
    return this.props.frequency;
  }
  get dayOfWeek() {
    return this.props.dayOfWeek;
  }
  get dayOfMonth() {
    return this.props.dayOfMonth;
  }
  get hour() {
    return this.props.hour;
  }
  get minute() {
    return this.props.minute;
  }
  get timezone() {
    return this.props.timezone;
  }
  get recipients() {
    return this.props.recipients;
  }
  get filters() {
    return this.props.filters;
  }
  get format() {
    return this.props.format;
  }
  get isActive() {
    return this.props.isActive;
  }
  get lastSentAt() {
    return this.props.lastSentAt;
  }
  get nextSendAt() {
    return this.props.nextSendAt;
  }
  get createdById() {
    return this.props.createdById;
  }
  get createdAt() {
    return this.props.createdAt;
  }
  get updatedAt() {
    return this.props.updatedAt;
  }

  static create(
    input: CreateReportScheduleInput,
    idGenerator: IIdGenerator,
  ): ReportScheduleEntity {
    // Validate recipients
    if (!input.recipients || input.recipients.length === 0) {
      throw new Error("At least one recipient is required");
    }
    if (input.recipients.length > MAX_RECIPIENTS) {
      throw new Error(`Maximum ${MAX_RECIPIENTS} recipients allowed`);
    }
    for (const email of input.recipients) {
      if (!EMAIL_REGEX.test(email)) {
        throw new Error(`Invalid email address: ${email}`);
      }
    }

    // Validate frequency-specific fields
    if (
      input.frequency === "WEEKLY" &&
      (input.dayOfWeek == null || input.dayOfWeek < 0 || input.dayOfWeek > 6)
    ) {
      throw new Error("dayOfWeek (0-6) is required for WEEKLY frequency");
    }
    if (
      input.frequency === "MONTHLY" &&
      (input.dayOfMonth == null ||
        input.dayOfMonth < 1 ||
        input.dayOfMonth > 28)
    ) {
      throw new Error("dayOfMonth (1-28) is required for MONTHLY frequency");
    }

    const now = new Date();
    const entity = new ReportScheduleEntity({
      id: idGenerator.generateId(),
      reportId: input.reportId,
      name: input.name,
      frequency: input.frequency,
      dayOfWeek:
        input.frequency === "WEEKLY" ? (input.dayOfWeek ?? null) : null,
      dayOfMonth:
        input.frequency === "MONTHLY" ? (input.dayOfMonth ?? null) : null,
      hour: input.hour ?? 8,
      minute: input.minute ?? 0,
      timezone: input.timezone ?? "Asia/Riyadh",
      recipients: input.recipients,
      filters: input.filters ?? null,
      format: input.format ?? "PDF",
      isActive: true,
      lastSentAt: null,
      nextSendAt: null,
      createdById: input.createdById,
      createdAt: now,
      updatedAt: now,
    });

    entity.computeNextSendAt();
    return entity;
  }

  static fromPersistence(props: ReportScheduleProps): ReportScheduleEntity {
    return new ReportScheduleEntity(props);
  }

  toPlainObject(): ReportScheduleProps {
    return { ...this.props };
  }

  /**
   * Check if a person is the owner of this schedule.
   */
  isOwnedBy(personId: string): boolean {
    return this.props.createdById === personId;
  }

  /**
   * Update schedule fields with validation and nextSendAt recomputation.
   */
  applyUpdate(changes: {
    name?: string;
    frequency?: "DAILY" | "WEEKLY" | "MONTHLY";
    dayOfWeek?: number | null;
    dayOfMonth?: number | null;
    hour?: number;
    recipients?: string[];
    format?: "PDF" | "CSV" | "XLSX";
  }): ReportScheduleEntity {
    const frequency = changes.frequency ?? this.props.frequency;

    // Validate frequency-specific fields
    const dayOfWeek =
      changes.dayOfWeek !== undefined
        ? changes.dayOfWeek
        : this.props.dayOfWeek;
    const dayOfMonth =
      changes.dayOfMonth !== undefined
        ? changes.dayOfMonth
        : this.props.dayOfMonth;

    if (
      frequency === "WEEKLY" &&
      (dayOfWeek == null || dayOfWeek < 0 || dayOfWeek > 6)
    ) {
      throw new Error("dayOfWeek (0-6) is required for WEEKLY frequency");
    }
    if (
      frequency === "MONTHLY" &&
      (dayOfMonth == null || dayOfMonth < 1 || dayOfMonth > 28)
    ) {
      throw new Error("dayOfMonth (1-28) is required for MONTHLY frequency");
    }

    // Validate recipients if provided
    if (changes.recipients) {
      if (changes.recipients.length === 0) {
        throw new Error("At least one recipient is required");
      }
      if (changes.recipients.length > MAX_RECIPIENTS) {
        throw new Error(`Maximum ${MAX_RECIPIENTS} recipients allowed`);
      }
      for (const email of changes.recipients) {
        if (!EMAIL_REGEX.test(email)) {
          throw new Error(`Invalid email address: ${email}`);
        }
      }
    }

    const entity = new ReportScheduleEntity({
      ...this.props,
      name: changes.name ?? this.props.name,
      frequency,
      dayOfWeek: frequency === "WEEKLY" ? (dayOfWeek ?? null) : null,
      dayOfMonth: frequency === "MONTHLY" ? (dayOfMonth ?? null) : null,
      hour: changes.hour ?? this.props.hour,
      recipients: changes.recipients ?? this.props.recipients,
      format: changes.format ?? this.props.format,
      updatedAt: new Date(),
    });
    entity.computeNextSendAt();
    return entity;
  }

  toggle(): ReportScheduleEntity {
    const entity = new ReportScheduleEntity({
      ...this.props,
      isActive: !this.props.isActive,
      updatedAt: new Date(),
    });
    // Recompute nextSendAt when reactivating
    if (entity.props.isActive) {
      entity.computeNextSendAt();
    }
    return entity;
  }

  markSent(): ReportScheduleEntity {
    const updated = new ReportScheduleEntity({
      ...this.props,
      lastSentAt: new Date(),
      updatedAt: new Date(),
    });
    updated.computeNextSendAt();
    return updated;
  }

  /**
   * Compute the next send time based on frequency, schedule config, and timezone.
   * Uses timezone-safe UTC calendar arithmetic and two-pass offset convergence.
   */
  private computeNextSendAt(): void {
    const now = new Date();
    const tz = this.props.timezone || DEFAULT_TIMEZONE;

    // Extract current wall-clock components in the target timezone (h23: 0-23)
    const z = getZonedDateParts(now, tz);

    let candidateYear = z.year;
    let candidateMonth = z.month; // 1-based
    let candidateDay = z.day;
    const targetHour = this.props.hour;
    const targetMinute = this.props.minute;
    const nowInTzMinutes = z.hour * 60 + z.minute;
    const targetInMinutes = targetHour * 60 + targetMinute;

    switch (this.props.frequency) {
      case "DAILY":
        if (targetInMinutes <= nowInTzMinutes) {
          candidateDay++;
        }
        break;

      case "WEEKLY": {
        const targetWeekday = this.props.dayOfWeek ?? 0;
        let daysUntil = targetWeekday - z.weekday;
        if (daysUntil < 0) daysUntil += 7;
        if (daysUntil === 0 && targetInMinutes <= nowInTzMinutes) daysUntil = 7;
        candidateDay += daysUntil;
        break;
      }

      case "MONTHLY": {
        candidateDay = this.props.dayOfMonth ?? 1;
        if (
          candidateDay < z.day ||
          (candidateDay === z.day && targetInMinutes <= nowInTzMinutes)
        ) {
          candidateMonth++;
        }
        break;
      }
    }

    // Normalize calendar overflow (e.g. day > daysInMonth or month > 12) in UTC
    const normalized = new Date(
      Date.UTC(candidateYear, candidateMonth - 1, candidateDay),
    );
    candidateYear = normalized.getUTCFullYear();
    candidateMonth = normalized.getUTCMonth() + 1;
    candidateDay = normalized.getUTCDate();

    this.props.nextSendAt = zonedDateTimeToUtc(
      candidateYear,
      candidateMonth,
      candidateDay,
      targetHour,
      targetMinute,
      0,
      0,
      tz,
    );
  }
}
