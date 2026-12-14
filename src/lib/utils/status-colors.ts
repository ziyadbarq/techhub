/**
 * Centralized Status & Tone Color Mapping
 *
 * Single source of truth for semantic status badges, dot indicators,
 * workflow step tones, and entity status color maps across TechHub.
 * Neutral states use semantic theme tokens (`bg-muted`, `text-muted-foreground`)
 * rather than raw Tailwind gray/slate/zinc palettes.
 */

export type StatusType =
  // Success states
  | "active"
  | "success"
  | "approved"
  | "completed"
  | "available"
  | "healthy"
  | "compliant"
  | "enabled"
  // Info/Progress states
  | "confirmed"
  | "in_progress"
  | "in-progress"
  | "info"
  | "synced"
  | "processing"
  // Warning states
  | "pending"
  | "warning"
  | "waiting"
  | "partial"
  | "expiring"
  | "due"
  // Error states
  | "failed"
  | "error"
  | "cancelled"
  | "inactive"
  | "overdue"
  | "expired"
  | "rejected"
  | "disabled"
  | "non_compliant"
  | "non-compliant"
  // Neutral states
  | "draft"
  | "unknown"
  | "na"
  | "none"
  // Special states
  | "reserved"
  | "checked_out"
  | "checked-out";

type ColorName = "green" | "blue" | "amber" | "red" | "neutral" | "purple";

/**
 * Soft semantic tone classes used by `<Badge variant="..." />` and workflow pills.
 */
export const BADGE_TONE_CLASSES = {
  success:
    "border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
  warning:
    "border-transparent bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  info: "border-transparent bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
  danger:
    "border-transparent bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300",
  purple:
    "border-transparent bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300",
  teal: "border-transparent bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300",
  rose: "border-transparent bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300",
  orange:
    "border-transparent bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300",
  pink: "border-transparent bg-pink-100 text-pink-800 dark:bg-pink-400/15 dark:text-pink-300",
  neutral: "border-border bg-muted text-muted-foreground",
} as const;

export type BadgeTone = keyof typeof BADGE_TONE_CLASSES;

/** Workflow step-type badge tone mapping. */
export const STEP_TYPE_TONE: Record<string, string> = {
  APPROVAL: BADGE_TONE_CLASSES.warning,
  EXECUTION: BADGE_TONE_CLASSES.success,
  INFO_ACK: BADGE_TONE_CLASSES.info,
  NOTIFICATION: BADGE_TONE_CLASSES.pink,
  AUTOMATION: BADGE_TONE_CLASSES.neutral,
  WEBHOOK: BADGE_TONE_CLASSES.purple,
  CONDITIONAL_BRANCH: BADGE_TONE_CLASSES.orange,
  DELAY: BADGE_TONE_CLASSES.neutral,
  SCHEDULE: BADGE_TONE_CLASSES.neutral,
  SUB_WORKFLOW: BADGE_TONE_CLASSES.teal,
  WAIT_FOR_EVENT: BADGE_TONE_CLASSES.neutral,
};

/** Workflow step-instance status pill: solid where it must catch the eye. */
export const STEP_STATUS: Record<string, { label: string; tone: string }> = {
  ACTIVE: {
    label: "In progress",
    tone: "bg-info text-info-foreground",
  },
  COMPLETED: { label: "Done", tone: BADGE_TONE_CLASSES.success },
  FAILED: { label: "Rejected", tone: BADGE_TONE_CLASSES.danger },
  CANCELLED: { label: "Cancelled", tone: BADGE_TONE_CLASSES.neutral },
  SKIPPED: { label: "Skipped", tone: BADGE_TONE_CLASSES.neutral },
  PENDING: { label: "Waiting", tone: BADGE_TONE_CLASSES.neutral },
};

/**
 * Map status to color name
 */
export function getStatusColor(status: StatusType | string): ColorName {
  const normalizedStatus = status.toLowerCase().replace(/_/g, "-");

  switch (normalizedStatus) {
    // Success (green)
    case "active":
    case "success":
    case "approved":
    case "completed":
    case "available":
    case "healthy":
    case "compliant":
    case "enabled":
    case "good":
    case "new":
      return "green";

    // Info/Progress (blue)
    case "confirmed":
    case "in-progress":
    case "info":
    case "synced":
    case "processing":
    case "ready":
      return "blue";

    // Warning (amber)
    case "pending":
    case "warning":
    case "waiting":
    case "partial":
    case "expiring":
    case "due":
    case "fair":
      return "amber";

    // Error (red)
    case "failed":
    case "error":
    case "cancelled":
    case "inactive":
    case "overdue":
    case "expired":
    case "rejected":
    case "disabled":
    case "non-compliant":
    case "poor":
      return "red";

    // Special (purple)
    case "reserved":
    case "checked-out":
      return "purple";

    // Default (neutral)
    default:
      return "neutral";
  }
}

/**
 * Get Tailwind CSS classes for a status badge
 * Returns: background with opacity + text color + hover state
 */
export function getStatusBadgeClasses(status: StatusType | string): string {
  const color = getStatusColor(status);

  const colorClasses: Record<ColorName, string> = {
    green:
      "bg-green-500/10 text-green-600 hover:bg-green-500/20 dark:text-green-400",
    blue: "bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 dark:text-blue-400",
    amber:
      "bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400",
    red: "bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400",
    neutral: "bg-muted text-muted-foreground hover:bg-muted/80",
    purple:
      "bg-purple-500/10 text-purple-600 hover:bg-purple-500/20 dark:text-purple-400",
  };

  return colorClasses[color];
}

/**
 * Get Tailwind CSS classes for a solid status badge
 * Returns: solid background + contrast text
 */
export function getStatusBadgeSolidClasses(
  status: StatusType | string,
): string {
  const color = getStatusColor(status);

  const colorClasses: Record<ColorName, string> = {
    green: "bg-green-600 text-white hover:bg-green-700",
    blue: "bg-blue-600 text-white hover:bg-blue-700",
    amber: "bg-amber-500 text-white hover:bg-amber-600",
    red: "bg-red-600 text-white hover:bg-red-700",
    neutral: "bg-muted-foreground text-background hover:bg-muted-foreground/90",
    purple: "bg-purple-600 text-white hover:bg-purple-700",
  };

  return colorClasses[color];
}

/**
 * Get dot/indicator color classes
 * Use for small status dots/circles
 */
export function getStatusDotClasses(status: StatusType | string): string {
  const color = getStatusColor(status);

  const colorClasses: Record<ColorName, string> = {
    green: "bg-green-500",
    blue: "bg-blue-500",
    amber: "bg-amber-500",
    red: "bg-red-500",
    neutral: "bg-muted-foreground/60",
    purple: "bg-purple-500",
  };

  return colorClasses[color];
}

/**
 * Get text color classes
 */
export function getStatusTextClasses(status: StatusType | string): string {
  const color = getStatusColor(status);

  const colorClasses: Record<ColorName, string> = {
    green: "text-green-600 dark:text-green-400",
    blue: "text-blue-600 dark:text-blue-400",
    amber: "text-amber-600 dark:text-amber-400",
    red: "text-red-600 dark:text-red-400",
    neutral: "text-muted-foreground",
    purple: "text-purple-600 dark:text-purple-400",
  };

  return colorClasses[color];
}

/**
 * Asset condition specific colors
 */
export function getConditionBadgeClasses(
  condition: "NEW" | "GOOD" | "FAIR" | "POOR" | string,
): string {
  switch (condition.toUpperCase()) {
    case "NEW":
      return getStatusBadgeClasses("success");
    case "GOOD":
      return getStatusBadgeClasses("info");
    case "FAIR":
      return getStatusBadgeClasses("warning");
    case "POOR":
      return getStatusBadgeClasses("error");
    default:
      return getStatusBadgeClasses("unknown");
  }
}

/**
 * Reservation status specific colors
 */
export const reservationStatusColors: Record<string, string> = {
  PENDING: getStatusBadgeClasses("pending"),
  CONFIRMED: getStatusBadgeClasses("confirmed"),
  ACTIVE: getStatusBadgeClasses("active"),
  COMPLETED: getStatusBadgeClasses("completed"),
  CANCELLED: getStatusBadgeClasses("cancelled"),
  EXPIRED: getStatusBadgeClasses("expired"),
};

/**
 * Disposal status specific colors
 */
export const disposalStatusColors: Record<string, string> = {
  DRAFT: getStatusBadgeClasses("draft"),
  PENDING_APPROVAL: getStatusBadgeClasses("pending"),
  APPROVED: getStatusBadgeClasses("approved"),
  IN_PROGRESS: getStatusBadgeClasses("in_progress"),
  COMPLETED: getStatusBadgeClasses("completed"),
  REJECTED: getStatusBadgeClasses("rejected"),
  CANCELLED: getStatusBadgeClasses("cancelled"),
};

/**
 * Compliance status specific colors
 */
export const complianceStatusColors: Record<string, string> = {
  COMPLIANT: getStatusBadgeClasses("compliant"),
  NON_COMPLIANT: getStatusBadgeClasses("non_compliant"),
  UNKNOWN: getStatusBadgeClasses("unknown"),
  NOT_EVALUATED: getStatusBadgeClasses("unknown"),
};
