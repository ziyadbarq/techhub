/**
 * Email action view queries.
 *
 * Read model for the `/workflows/email-action/[token]` confirmation page.
 * Reading a link never consumes it.
 */

import type {
  EmailActionTokenDetails,
  IEmailActionTokenService,
} from "@/core/services/email-action-token.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";

export function peekEmailActionToken(
  token: string,
): Promise<EmailActionTokenDetails | null> {
  return getContainer()
    .get<IEmailActionTokenService>(DI_TOKENS.IWorkflowEmailActionTokenService)
    .peek(token);
}
