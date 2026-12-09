import { inject, injectable } from "inversify";
import type { PrismaClient } from "@/generated/prisma/server";
import { DI_TOKENS } from "@/di/types";
import type {
  ILookupProvider,
  LookupOption,
  LookupValidationResult,
} from "@/core/domain/workflow/lookup-provider.interface";
import type { Tx } from "@/core/repositories/workflow/types";

const APPROVER_NAMES = {
  assignees: {
    // Same "active" rule the engine uses when it snapshots assignees at
    // submission (linked Person is active), so the form never shows someone
    // the request won't actually be assigned to.
    where: { user: { person: { isActive: true } } },
    select: {
      role: true,
      user: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
};

/** Every access service, with room to grow; a bound, not a page size. */
export const ACCESS_SERVICES_MAX = 1000;

@injectable()
export class AccessServiceLookupProvider implements ILookupProvider {
  readonly key = "ACCESS_SERVICES";

  /**
   * The services are a list administrators keep, which people scroll as
   * well as search: the picker shows all of them, not the first few.
   */
  readonly maxResults = ACCESS_SERVICES_MAX;

  constructor(
    @inject(DI_TOKENS.PrismaClient)
    private readonly prisma: PrismaClient,
  ) {}

  private db(tx?: Tx) {
    return (tx ?? this.prisma) as PrismaClient;
  }

  async search(
    query: string,
    _userId: string,
    limit: number,
    tx?: Tx,
  ): Promise<LookupOption[]> {
    const rows = await this.db(tx).accessService.findMany({
      where: {
        isActive: true,
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { slug: { contains: query, mode: "insensitive" } },
        ],
      },
      take: Math.min(limit, this.maxResults),
      orderBy: { name: "asc" },
      include: APPROVER_NAMES,
    });

    return rows.map((r) => this.toOption(r));
  }

  async findById(
    id: string,
    _userId: string,
    tx?: Tx,
  ): Promise<LookupOption | null> {
    const row = await this.db(tx).accessService.findUnique({
      where: { id, isActive: true },
      include: APPROVER_NAMES,
    });
    return row ? this.toOption(row) : null;
  }

  async validate(
    id: string,
    _userId: string,
    tx?: Tx,
  ): Promise<LookupValidationResult> {
    const row = await this.db(tx).accessService.findUnique({
      where: { id },
      select: { isActive: true },
    });
    if (!row) return { valid: false, reason: "Access service not found." };
    if (!row.isActive)
      return { valid: false, reason: "Access service is inactive." };
    return { valid: true };
  }

  async isEligible(_id: string, _userId: string, _tx?: Tx): Promise<boolean> {
    // All authenticated employees are eligible to request any active service.
    return true;
  }

  private toOption(row: {
    id: string;
    name: string;
    slug: string;
    requireManagerApproval: boolean;
    instructions: string | null;
    assignees?: Array<{
      role: string;
      user: { id: string; name: string | null; email: string } | null;
    }>;
  }): LookupOption {
    // Who will act on the request, so the requester sees the approval chain
    // before submitting and can inspect quick details. The engine still
    // resolves the real assignees from the submission snapshot.
    const peopleFor = (role: string) =>
      (row.assignees ?? [])
        .filter((a) => a.role === role && a.user)
        .map((a) => ({
          id: a.user!.id,
          name: a.user!.name?.trim() || a.user!.email,
        }));
    return {
      id: row.id,
      label: row.name,
      publicMetadata: {
        // Stable across environments; conditions compare this, not the id.
        slug: row.slug,
        requireManagerApproval: row.requireManagerApproval,
        instructions: row.instructions ?? null,
        owners: peopleFor("OWNER"),
        cybersecurity: peopleFor("CYBERSECURITY"),
        implementers: peopleFor("IMPLEMENTER"),
      },
    };
  }
}
