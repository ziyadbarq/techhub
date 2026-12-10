/**
 * User provisioning commands for workflow admin routes.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type {
  EnsureUserAccountsForPeopleUseCase,
  ResolvePeopleByNameUseCase,
} from "@/core/use-cases/user-provisioning";

/** Gives an account to each matched person who has none; inactive or excluded people get none. */
export function ensureUserAccountsForPeople(input: {
  personIds: string[];
  requestedBy: string;
}) {
  return getContainer()
    .get<EnsureUserAccountsForPeopleUseCase>(
      DI_TOKENS.EnsureUserAccountsForPeopleUseCase,
    )
    .execute({ personIds: input.personIds, requestedBy: input.requestedBy });
}

/**
 * Resolves Active Directory display names to people and user accounts,
 * creating accounts for matched people who have none yet.
 */
export function resolvePeopleByName(input: {
  names: string[];
  requestedBy: string | null;
}) {
  return getContainer()
    .get<ResolvePeopleByNameUseCase>(DI_TOKENS.ResolvePeopleByNameUseCase)
    .execute({ names: input.names, requestedBy: input.requestedBy });
}
