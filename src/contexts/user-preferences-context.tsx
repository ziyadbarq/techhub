"use client";

/**
 * User Preferences Context
 *
 * Fetches the signed-in user's preferences (timezone, dateFormat, currencyDisplay)
 * once per session and exposes `useUserPreferences()` and `useDateFormat()` so
 * every client component formats timestamps consistently without hydration drift.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSessionContext } from "@/contexts/session-context";
import {
  getMyPreferencesAction,
  type UserPreferencesDTO,
} from "@/interface-adapters/controllers/my-dashboard.controller";
import {
  DEFAULT_DATE_FORMAT,
  DEFAULT_TIMEZONE,
  formatCalendarDate as formatCalendarDateCore,
  formatCalendarDateInputValue as formatCalendarDateInputValueCore,
  formatDate as formatDateCore,
  formatDateFull as formatDateFullCore,
  formatDateInputValue as formatDateInputValueCore,
  formatDateShort as formatDateShortCore,
  formatDateTime as formatDateTimeCore,
  formatDateTimeWithTz as formatDateTimeWithTzCore,
  formatRelativeTime as formatRelativeTimeCore,
  formatTime as formatTimeCore,
  formatTime24 as formatTime24Core,
  formatTimestampExport as formatTimestampExportCore,
  getTimezoneAbbreviation,
  resolveTimeZone,
  USER_DATE_FORMATS,
  type UserDateFormat,
} from "@/lib/utils/date-format";

interface UserPreferencesContextValue {
  preferences: UserPreferencesDTO | null;
  timezone: string;
  dateFormat: UserDateFormat;
  isLoading: boolean;
  refreshPreferences: () => Promise<void>;
  setPreferencesOptimistic: (next: UserPreferencesDTO) => void;
}

const UserPreferencesContext =
  createContext<UserPreferencesContextValue | null>(null);

function resolveDateFormat(value?: string | null): UserDateFormat {
  if (value && (USER_DATE_FORMATS as readonly string[]).includes(value)) {
    return value as UserDateFormat;
  }
  return DEFAULT_DATE_FORMAT;
}

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = useSessionContext();
  const userId = user?.id ?? null;
  const [preferences, setPreferences] = useState<UserPreferencesDTO | null>(
    null,
  );
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const latestUserId = useRef(userId);

  const refreshPreferences = useCallback(async () => {
    const forUser = latestUserId.current;
    if (!forUser) {
      setPreferences(null);
      setLoadedFor(null);
      return;
    }

    try {
      const result = await getMyPreferencesAction();
      if (latestUserId.current !== forUser) return;
      if (result.success) {
        setPreferences(result.data);
      }
    } finally {
      if (latestUserId.current === forUser) {
        setLoadedFor(forUser);
      }
    }
  }, []);

  useEffect(() => {
    latestUserId.current = userId;
    if (!isPending) {
      void refreshPreferences();
    }
  }, [isPending, refreshPreferences, userId]);

  const setPreferencesOptimistic = useCallback((next: UserPreferencesDTO) => {
    setPreferences(next);
  }, []);

  const timezone = resolveTimeZone(preferences?.timezone);
  const dateFormat = resolveDateFormat(preferences?.dateFormat);
  const isLoading = isPending || (userId !== null && loadedFor !== userId);

  const value = useMemo<UserPreferencesContextValue>(
    () => ({
      preferences,
      timezone,
      dateFormat,
      isLoading,
      refreshPreferences,
      setPreferencesOptimistic,
    }),
    [
      preferences,
      timezone,
      dateFormat,
      isLoading,
      refreshPreferences,
      setPreferencesOptimistic,
    ],
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

/**
 * Access the current user's preferences and optimistic updater.
 * Safe outside `UserPreferencesProvider` (returns defaults).
 */
export function useUserPreferences(): UserPreferencesContextValue {
  const context = useContext(UserPreferencesContext);
  if (context) return context;
  return {
    preferences: null,
    timezone: DEFAULT_TIMEZONE,
    dateFormat: DEFAULT_DATE_FORMAT,
    isLoading: false,
    refreshPreferences: async () => {},
    setPreferencesOptimistic: () => {},
  };
}

/**
 * Pre-bound date & timestamp formatting helpers respecting the signed-in user's
 * timezone and date format preferences (defaulting to `Asia/Riyadh` & `dd/MM/yyyy`).
 */
export function useDateFormat() {
  const { timezone, dateFormat } = useUserPreferences();

  return useMemo(() => {
    const opts = { timeZone: timezone, dateFormat };
    return {
      timezone,
      dateFormat,
      timezoneAbbreviation: getTimezoneAbbreviation(timezone),
      formatDate: (date: Date | string | number | null | undefined) =>
        formatDateCore(date, opts),
      formatDateShort: (date: Date | string | number | null | undefined) =>
        formatDateShortCore(date, { timeZone: timezone }),
      formatDateFull: (date: Date | string | number | null | undefined) =>
        formatDateFullCore(date, { timeZone: timezone }),
      formatDateTime: (date: Date | string | number | null | undefined) =>
        formatDateTimeCore(date, opts),
      formatDateTimeWithTz: (date: Date | string | number | null | undefined) =>
        formatDateTimeWithTzCore(date, opts),
      formatTime: (
        date: Date | string | number | null | undefined,
        withSeconds?: boolean,
      ) => formatTimeCore(date, { timeZone: timezone, withSeconds }),
      formatTime24: (
        date: Date | string | number | null | undefined,
        withSeconds?: boolean,
      ) => formatTime24Core(date, { timeZone: timezone, withSeconds }),
      formatRelativeTime: (
        date: Date | string | number | null | undefined,
        compact?: boolean,
      ) => formatRelativeTimeCore(date, { compact }),
      formatDateInputValue: (date: unknown) =>
        formatDateInputValueCore(date, timezone),
      formatCalendarDate: (date: unknown) =>
        formatCalendarDateCore(date, dateFormat),
      formatCalendarDateInputValue: (date: unknown) =>
        formatCalendarDateInputValueCore(date),
      formatTimestampExport: (
        date: Date | string | number | null | undefined,
        exportOpts?: { withSeconds?: boolean; withTimezone?: boolean },
      ) =>
        formatTimestampExportCore(date, {
          timeZone: timezone,
          ...exportOpts,
        }),
    };
  }, [timezone, dateFormat]);
}
