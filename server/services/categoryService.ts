import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {ManagedCategoryFormValues} from '../../shared/schemas/equipment';
import type {ManagedCategoryRecord} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1CategoryRepository} from '../repositories/categoryRepository';
import {isUniqueConstraintError} from '../repositories/normalize';

export class CategoryService {
  constructor(private readonly repository: D1CategoryRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean},
  ): Promise<readonly ManagedCategoryRecord[]> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.list(unitId, options?.includeArchived ?? true);
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: ManagedCategoryFormValues,
    requestedUnitId?: string,
  ): Promise<ManagedCategoryRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const trimmedName = input.name.trim();
    const existing = await this.repository.findByName(unitId, trimmedName);
    if (existing) {
      throw new ApiError(409, 'CONFLICT', `הקטגוריה ״${trimmedName}״ כבר קיימת ביחידה.`);
    }
    const categoryId = `cat-${crypto.randomUUID().slice(0, 8)}`;
    try {
      return await this.repository.createWithAudit(
        {
          categoryId,
          unitId,
          name: trimmedName,
          defaultFamily: input.defaultFamily,
          nowIso: getNow().toISOString(),
        },
        {
          actorUserId: principal.userId,
          actorUnitId: principal.unitId,
          requestId,
          action: 'category:create',
          resourceType: 'equipment_category',
          resourceId: categoryId,
          outcome: 'success',
          metadata: {unitId, name: trimmedName},
        },
      );
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'CONFLICT', `הקטגוריה ״${trimmedName}״ כבר קיימת ביחידה.`);
      }
      throw err;
    }
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    categoryId: string,
    input: ManagedCategoryFormValues,
    requestedUnitId?: string,
  ): Promise<ManagedCategoryRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, categoryId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'הקטגוריה המבוקשת לא נמצאה.');
    }
    const trimmedName = input.name.trim();
    const duplicate = await this.repository.findByName(unitId, trimmedName);
    if (duplicate && duplicate.categoryId !== categoryId) {
      throw new ApiError(409, 'CONFLICT', `הקטגוריה ״${trimmedName}״ כבר קיימת ביחידה.`);
    }
    try {
      const updated = await this.repository.updateWithAudit(
        {
          unitId,
          categoryId,
          name: trimmedName,
          defaultFamily: input.defaultFamily,
          nowIso: getNow().toISOString(),
        },
        {
          actorUserId: principal.userId,
          actorUnitId: principal.unitId,
          requestId,
          action: 'category:update',
          resourceType: 'equipment_category',
          resourceId: categoryId,
          outcome: 'success',
          metadata: {unitId, name: trimmedName},
        },
      );
      if (!updated) {
        throw new ApiError(404, 'NOT_FOUND', 'הקטגוריה המבוקשת לא נמצאה.');
      }
      return updated;
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'CONFLICT', `הקטגוריה ״${trimmedName}״ כבר קיימת ביחידה.`);
      }
      throw err;
    }
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    categoryId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<ManagedCategoryRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, categoryId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'הקטגוריה המבוקשת לא נמצאה.');
    }
    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        categoryId,
        isArchived,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'category:archive' : 'category:restore',
        resourceType: 'equipment_category',
        resourceId: categoryId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'הקטגוריה המבוקשת לא נמצאה.');
    }
    return updated;
  }
}
