/**
 * Email action token service contract.
 *
 * Mints and consumes single-use, expiring tokens that allow an assignee to
 * take a workflow action directly from an email link.
 */

import type { ActionKind } from "@/core/domain/workflow";

export interface MintTokenInput {
  userId: string;
  stepInstanceId: string;
  action: ActionKind;
  ttlHours?: number;
}

export interface MintTokenResult {
  token: string;
  expiresAt: Date;
}

/** What an email link is for, read without using it up. */
export interface EmailActionTokenDetails {
  action: ActionKind;
  /** The person the link was sent to; only they may use it. */
  userId: string;
  /** ACTIVE, CONSUMED, EXPIRED or REVOKED; ACTIVE past its expiry reads EXPIRED. */
  status: string;
  requestId: string;
  referenceNumber: string;
  formName: string;
  requesterName: string;
  stepKey: string;
  /** Whether the step is still waiting (an action is still possible). */
  stepActive: boolean;
}

export interface IEmailActionTokenService {
  mint(input: MintTokenInput): Promise<MintTokenResult>;
  /** Read a link's details without consuming it (the confirmation page). */
  peek(token: string): Promise<EmailActionTokenDetails | null>;
  consume(token: string, comment?: string): Promise<void>;
}
