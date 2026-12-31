import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {ContactFormValues} from '../../shared/schemas/operations';
import type {ContactPreview} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1ContactRepository} from '../repositories/contactRepository';

export class ContactService {
  constructor(private readonly repository: D1ContactRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean; readonly q?: string},
  ): Promise<readonly ContactPreview[]> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.list(unitId, options?.includeArchived ?? false, options?.q);
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: ContactFormValues,
    requestedUnitId?: string,
  ): Promise<ContactPreview> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const contactId = `cnt-${crypto.randomUUID().slice(0, 8)}`;
    return this.repository.createWithAudit(
      {
        contactId,
        unitId,
        name: input.name,
        roleTitle: input.roleTitle,
        departmentOrVendor: input.departmentOrVendor,
        kind: input.kind,
        phone: input.phone,
        email: input.email,
        linkedEquipmentIds: input.linkedEquipmentIds,
        serviceAgreementStartIso: input.serviceAgreementStartIso,
        serviceAgreementEndIso: input.serviceAgreementEndIso,
        notes: input.notes,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'contact:create',
        resourceType: 'contact',
        resourceId: contactId,
        outcome: 'success',
        metadata: {unitId, name: input.name, kind: input.kind},
      },
    );
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    contactId: string,
    input: ContactFormValues,
    requestedUnitId?: string,
  ): Promise<ContactPreview> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, contactId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'איש הקשר המבוקש לא נמצא.');
    }
    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        contactId,
        name: input.name,
        roleTitle: input.roleTitle,
        departmentOrVendor: input.departmentOrVendor,
        kind: input.kind,
        phone: input.phone,
        email: input.email,
        linkedEquipmentIds: input.linkedEquipmentIds,
        serviceAgreementStartIso: input.serviceAgreementStartIso,
        serviceAgreementEndIso: input.serviceAgreementEndIso,
        notes: input.notes,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'contact:update',
        resourceType: 'contact',
        resourceId: contactId,
        outcome: 'success',
        metadata: {unitId, name: input.name},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'איש הקשר המבוקש לא נמצא.');
    }
    return updated;
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    contactId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<ContactPreview> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, contactId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'איש הקשר המבוקש לא נמצא.');
    }
    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        contactId,
        isArchived,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'contact:archive' : 'contact:restore',
        resourceType: 'contact',
        resourceId: contactId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'איש הקשר המבוקש לא נמצא.');
    }
    return updated;
  }
}
