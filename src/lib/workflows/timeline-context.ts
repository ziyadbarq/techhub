import "server-only";

import { getPrisma } from "@/lib/di/get-prisma";
import { stepName } from "@/lib/workflows/builder/graph";

import {
  describeTimeline,
  type TimelineContext,
  type TimelineItem,
} from "./timeline";

interface AuditRow {
  id: string;
  action: string;
  createdAt: Date;
  stepInstanceId: string | null;
  actorSystem: string | null;
  payloadJson: unknown;
  actor: { id?: string; name: string | null; email: string } | null;
}

/**
 * Loads what the timeline needs to name things (steps, people, hold
 * reasons, outcome codes) and describes the entries.
 * `extraUserIds` are other people to name, e.g. from person fields.
 */
export async function buildRequestTimeline(input: {
  requestId: string;
  graphJson: unknown;
  entries: readonly AuditRow[];
  extraUserIds?: Iterable<string>;
}): Promise<{ items: TimelineItem[]; userName: Map<string, string> }> {
  const graphSteps =
    (
      input.graphJson as {
        steps?: Array<{ key: string; name?: string }>;
      } | null
    )?.steps ?? [];
  const nameOfKey = (key: string) =>
    stepName({ key, name: graphSteps.find((g) => g.key === key)?.name });

  const stepInstances = await getPrisma().stepInstance.findMany({
    where: { requestId: input.requestId },
    select: {
      id: true,
      stepKey: true,
      snapshots: { select: { userId: true } },
    },
  });
  const stepById = new Map(stepInstances.map((s) => [s.id, s]));

  const userIds = new Set<string>(input.extraUserIds ?? []);
  for (const s of stepInstances)
    for (const a of s.snapshots) userIds.add(a.userId);
  const holdReasonIds = new Set<string>();
  const outcomeCodeIds = new Set<string>();
  for (const e of input.entries) {
    const p = (e.payloadJson ?? {}) as Record<string, unknown>;
    if (typeof p.toUserId === "string") userIds.add(p.toUserId);
    if (Array.isArray(p.fromUserIds))
      for (const u of p.fromUserIds) if (typeof u === "string") userIds.add(u);
    if (typeof p.holdReasonId === "string") holdReasonIds.add(p.holdReasonId);
    if (typeof p.outcomeCodeId === "string")
      outcomeCodeIds.add(p.outcomeCodeId);
  }

  const [users, holdReasons, outcomeCodes] = await Promise.all([
    userIds.size
      ? getPrisma().user.findMany({
          where: { id: { in: Array.from(userIds) } },
          select: { id: true, name: true, email: true },
        })
      : [],
    holdReasonIds.size
      ? getPrisma().holdReason.findMany({
          where: { id: { in: Array.from(holdReasonIds) } },
          select: { id: true, label: true },
        })
      : [],
    outcomeCodeIds.size
      ? getPrisma().outcomeCode.findMany({
          where: { id: { in: Array.from(outcomeCodeIds) } },
          select: { id: true, label: true },
        })
      : [],
  ]);
  const userName = new Map(users.map((u) => [u.id, u.name || u.email]));
  const holdLabel = new Map(holdReasons.map((r) => [r.id, r.label]));
  const codeLabel = new Map(outcomeCodes.map((c) => [c.id, c.label]));

  const ctx: TimelineContext = {
    stepNameOf: (id) => {
      const s = id ? stepById.get(id) : undefined;
      return s ? nameOfKey(s.stepKey) : null;
    },
    stepNameOfKey: nameOfKey,
    userName: (id) => userName.get(id) ?? null,
    holdReason: (id) => holdLabel.get(id) ?? null,
    outcomeCode: (id) => codeLabel.get(id) ?? null,
    assigneesOf: (id) => stepById.get(id)?.snapshots.map((a) => a.userId) ?? [],
  };

  const items = describeTimeline(
    input.entries.map((e) => ({
      id: e.id,
      action: e.action,
      createdAt: e.createdAt,
      stepInstanceId: e.stepInstanceId,
      actorId: e.actor?.id ?? null,
      actorName: e.actor ? e.actor.name || e.actor.email : null,
      actorSystem: e.actorSystem,
      payload: e.payloadJson,
    })),
    ctx,
  );
  return { items, userName };
}
