import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {EquipmentFormValues} from '../../shared/schemas/equipment';
import type {EquipmentOperationalStatus} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1EquipmentRepository} from '../repositories/equipmentRepository';
import {isUniqueConstraintError, normalizeOptionalText} from '../repositories/normalize';
import type {EquipmentDto, PaginatedResult} from '../repositories/types';

export interface EquipmentQueryInput {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly categoryId?: string;
  readonly locationId?: string;
  readonly status?: EquipmentOperationalStatus;
  readonly unitId?: string;
  readonly includeInactive?: boolean;
}

export type EquipmentWriteInput = EquipmentFormValues & {
  readonly categoryId?: string;
  readonly locationId?: string;
};

const CONFLICT_LABELS: Record<'qrCode' | 'serialNumber' | 'assetNumber', string> = {
  qrCode: 'קוד QR',
  serialNumber: 'מספר סידורי',
  assetNumber: 'מספר נכס',
};

export class EquipmentService {
  constructor(private readonly repository: D1EquipmentRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    query: EquipmentQueryInput,
  ): Promise<PaginatedResult<EquipmentDto>> {
    const unitId = resolveScopedUnitId(principal, query.unitId);
    return this.repository.list({
      unitId,
      q: query.q,
      categoryId: query.categoryId,
      locationId: query.locationId,
      status: query.status,
      includeInactive: query.includeInactive,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  async getById(
    principal: AuthenticatedPrincipal,
    eqId: string,
    requestedUnitId?: string,
  ): Promise<EquipmentDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const record = await this.repository.findById(unitId, eqId);
    if (!record) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${eqId} לא נמצאה.`);
    }
    return record;
  }

  async findByQrCode(
    principal: AuthenticatedPrincipal,
    code: string,
    requestedUnitId?: string,
  ): Promise<readonly EquipmentDto[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    return this.repository.findByQrCode(unitId, code);
  }

  private async resolveCategoryAndLocation(unitId: string, input: EquipmentWriteInput) {
    let categoryId = input.categoryId;
    let createCategory: {readonly name: string; readonly defaultFamily: string | null} | undefined;
    if (categoryId) {
      const exists = await this.repository.findCategoryById(unitId, categoryId);
      if (!exists) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'הקטגוריה שנבחרה אינה קיימת ביחידה.');
      }
    } else {
      const foundId = await this.repository.resolveCategoryIdByName(unitId, input.category);
      if (foundId) {
        categoryId = foundId;
      } else {
        categoryId = `cat-${crypto.randomUUID().slice(0, 8)}`;
        createCategory = {name: input.category.trim(), defaultFamily: input.family.trim()};
      }
    }

    const floor = normalizeOptionalText(input.floor);
    const room = normalizeOptionalText(input.room);
    let locationId = input.locationId;
    let createLocation:
      | {
          readonly building: string;
          readonly department: string;
          readonly floor: string | null;
          readonly room: string | null;
        }
      | undefined;
    if (locationId) {
      const exists = await this.repository.findLocationById(unitId, locationId);
      if (!exists) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'המיקום שנבחר אינו קיים ביחידה.');
      }
    } else {
      const foundId = await this.repository.resolveLocationIdBySignature(
        unitId,
        input.building,
        input.department,
        floor,
        room,
      );
      if (foundId) {
        locationId = foundId;
      } else {
        locationId = `loc-${crypto.randomUUID().slice(0, 8)}`;
        createLocation = {
          building: input.building.trim(),
          department: input.department.trim(),
          floor,
          room,
        };
      }
    }

    return {categoryId, createCategory, locationId, createLocation};
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: EquipmentWriteInput,
    requestedUnitId?: string,
  ): Promise<EquipmentDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const eqId = input.eqId.trim();
    const existing = await this.repository.findById(unitId, eqId);
    if (existing) {
      throw new ApiError(409, 'CONFLICT', `רשומת ציוד עם המזהה ${eqId} כבר קיימת.`);
    }

    const qrCode = normalizeOptionalText(input.qrCode);
    const serialNumber = normalizeOptionalText(input.serialNumber);
    const assetNumber = normalizeOptionalText(input.assetNumber);

    const conflict = await this.repository.findIdentifierConflicts(unitId, {
      qrCode,
      serialNumber,
      assetNumber,
    });
    if (conflict) {
      throw new ApiError(
        409,
        'CONFLICT',
        `כבר קיימת רשומת ציוד ביחידה עם אותו ${CONFLICT_LABELS[conflict]}.`,
      );
    }

    const refs = await this.resolveCategoryAndLocation(unitId, input);
    const nowIso = getNow().toISOString();

    try {
      return await this.repository.createWithAudit(
        {
          unitId,
          eqId,
          ...refs,
          name: input.name,
          family: input.family,
          recordKind: input.recordKind,
          quantity: input.recordKind === 'individual' ? 1 : input.quantity,
          manufacturer: normalizeOptionalText(input.manufacturer),
          model: normalizeOptionalText(input.model),
          serialNumber,
          assetNumber,
          qrCode,
          status: input.status,
          isUnscheduled: input.isUnscheduled,
          unscheduledReason: normalizeOptionalText(input.unscheduledReason),
          nowIso,
        },
        {
          actorUserId: principal.userId,
          actorUnitId: principal.unitId,
          requestId,
          action: 'equipment:create',
          resourceType: 'equipment',
          resourceId: eqId,
          outcome: 'success',
          metadata: {unitId, eqId, recordKind: input.recordKind, quantity: input.quantity},
        },
      );
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'CONFLICT', 'קיימת התנגשות במזהה ייחודי (מזהה ציוד, QR, סידורי או נכס).');
      }
      throw err;
    }
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    targetEqId: string,
    input: EquipmentWriteInput,
    requestedUnitId?: string,
  ): Promise<EquipmentDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, targetEqId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${targetEqId} לא נמצאה.`);
    }

    const qrCode = normalizeOptionalText(input.qrCode);
    const serialNumber = normalizeOptionalText(input.serialNumber);
    const assetNumber = normalizeOptionalText(input.assetNumber);

    const conflict = await this.repository.findIdentifierConflicts(
      unitId,
      {qrCode, serialNumber, assetNumber},
      targetEqId,
    );
    if (conflict) {
      throw new ApiError(
        409,
        'CONFLICT',
        `כבר קיימת רשומת ציוד ביחידה עם אותו ${CONFLICT_LABELS[conflict]}.`,
      );
    }

    const refs = await this.resolveCategoryAndLocation(unitId, input);
    const nowIso = getNow().toISOString();

    try {
      const updated = await this.repository.updateWithAudit(
        targetEqId,
        {
          unitId,
          eqId: targetEqId,
          ...refs,
          name: input.name,
          family: input.family,
          recordKind: input.recordKind,
          quantity: input.recordKind === 'individual' ? 1 : input.quantity,
          manufacturer: normalizeOptionalText(input.manufacturer),
          model: normalizeOptionalText(input.model),
          serialNumber,
          assetNumber,
          qrCode,
          status: input.status,
          isUnscheduled: input.isUnscheduled,
          unscheduledReason: normalizeOptionalText(input.unscheduledReason),
          nowIso,
        },
        {
          actorUserId: principal.userId,
          actorUnitId: principal.unitId,
          requestId,
          action: 'equipment:update',
          resourceType: 'equipment',
          resourceId: targetEqId,
          outcome: 'success',
          metadata: {unitId, eqId: targetEqId},
        },
      );
      if (!updated) {
        throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${targetEqId} לא נמצאה.`);
      }
      return updated;
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'CONFLICT', 'קיימת התנגשות במזהה ייחודי (QR, סידורי או נכס).');
      }
      throw err;
    }
  }

  async archive(
    principal: AuthenticatedPrincipal,
    requestId: string,
    eqId: string,
    requestedUnitId?: string,
  ): Promise<EquipmentDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, eqId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${eqId} לא נמצאה.`);
    }
    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        eqId,
        status: 'archived',
        isActive: false,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'equipment:archive',
        resourceType: 'equipment',
        resourceId: eqId,
        outcome: 'success',
        metadata: {unitId, previousStatus: existing.status},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${eqId} לא נמצאה.`);
    }
    return updated;
  }

  async restore(
    principal: AuthenticatedPrincipal,
    requestId: string,
    eqId: string,
    requestedUnitId?: string,
  ): Promise<EquipmentDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, eqId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${eqId} לא נמצאה.`);
    }
    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        eqId,
        status: 'active',
        isActive: true,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'equipment:restore',
        resourceType: 'equipment',
        resourceId: eqId,
        outcome: 'success',
        metadata: {unitId, previousStatus: existing.status},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${eqId} לא נמצאה.`);
    }
    return updated;
  }
}
