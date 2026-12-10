import { injectable, inject } from "inversify";
import { ValidationError } from "@/core/domain/errors/validation.error";
import { ConflictError } from "@/core/domain/errors/conflict.error";
import { formatDateInputValue } from "@/core/domain/utils/date-format";
import { DI_TOKENS } from "@/di/types";
import type { IAssetReservationRepository } from "@/core/repositories/asset-reservation.repository.interface";
import type { IAssetReservationConflictRepository } from "@/core/repositories/asset-reservation-conflict.repository.interface";
import type { IAssetAssignmentRepository } from "@/core/repositories/asset-assignment.repository.interface";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type { IIdGenerator } from "@/core/services/id-generator.service.interface";
import type { IUnitOfWork } from "@/core/services/unit-of-work.service.interface";
import { AssetReservation } from "@/core/domain/entities/asset-reservation.entity";
import { LogExecution } from "@/lib/decorators";

export interface CreateReservationRequest {
  assetId: string;
  reservedForPersonId?: string;
  reservedForOrgUnitId?: string;
  reservedById: string;
  startDate: Date;
  endDate: Date;
  purpose?: string;
  notes?: string;
}

@injectable()
export class CreateReservationUseCase {
  constructor(
    @inject(DI_TOKENS.IAssetReservationRepository)
    private readonly reservationRepository: IAssetReservationRepository,
    @inject(DI_TOKENS.IAssetReservationConflictRepository)
    private readonly conflictRepository: IAssetReservationConflictRepository,
    @inject(DI_TOKENS.IAssetAssignmentRepository)
    private readonly assignmentRepository: IAssetAssignmentRepository,
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
    @inject(DI_TOKENS.IIdGenerator)
    private readonly idGenerator: IIdGenerator,
    @inject(DI_TOKENS.IUnitOfWork)
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  @LogExecution("reservation.create")
  async execute(request: CreateReservationRequest): Promise<AssetReservation> {
    // Business rule validation
    if (request.endDate <= request.startDate) {
      throw new ValidationError("End date must be after start date");
    }

    // The conflict checks and the insert run in one transaction, with a row
    // lock on the asset so two concurrent requests cannot both pass the
    // one-active-reservation-per-asset check and double-book.
    return this.unitOfWork.execute(async () => {
      // CRITICAL: Check if asset has ANY active reservation (strict
      // one-at-a-time policy). Locks the asset row first.
      const existingReservations =
        await this.reservationRepository.findByAssetIdForUpdate(
          request.assetId,
        );

      // CRITICAL: Block reservation if asset already has an active assignment
      const activeAssignments =
        await this.assignmentRepository.findActiveByAsset(request.assetId);

      if (activeAssignments.length > 0) {
        this.logger.warn("Reservation blocked - asset has active assignment", {
          assetId: request.assetId,
          activeAssignmentCount: activeAssignments.length,
        });

        throw new ValidationError(
          "This asset is currently assigned and cannot be reserved. Please return the asset to inventory before creating a reservation.",
        );
      }

      // Block if there's ANY active reservation, regardless of dates
      const activeReservations = existingReservations.filter(
        (r) =>
          r.status === "PENDING" ||
          r.status === "CONFIRMED" ||
          r.status === "ACTIVE",
      );

      if (activeReservations.length > 0) {
        const conflictDetails = activeReservations
          .map(
            (r) =>
              `${formatDateInputValue(r.startDate)} to ${formatDateInputValue(r.endDate)} (${r.status})`,
          )
          .join(", ");

        this.logger.warn("Reservation blocked - asset has active reservation", {
          assetId: request.assetId,
          requestedStart: request.startDate,
          requestedEnd: request.endDate,
          activeReservationCount: activeReservations.length,
        });

        throw new ConflictError(
          `This asset already has an active reservation and cannot be reserved again. Existing reservation: ${conflictDetails}`,
        );
      }

      // Create the reservation (only if no conflicts)
      const reservation = AssetReservation.create(
        {
          assetId: request.assetId,
          reservedForPersonId: request.reservedForPersonId,
          reservedForOrgUnitId: request.reservedForOrgUnitId,
          reservedById: request.reservedById,
          startDate: request.startDate,
          endDate: request.endDate,
          purpose: request.purpose,
          note: request.notes,
        },
        this.idGenerator,
      );

      return this.reservationRepository.create(reservation);
    });
  }
}
