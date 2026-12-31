import {getNow} from '../../shared/domain/clock';
import {canVerifyVendorCertificate} from '../../shared/domain/vendorCertificates';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {VendorCertificateBodyValues} from '../../shared/schemas/operations';
import type {VendorCertificateRecord} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1VendorCertificateRepository} from '../repositories/vendorCertificateRepository';

export class VendorCertificateService {
  constructor(private readonly repository: D1VendorCertificateRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean},
  ): Promise<{
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  }> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.list(unitId, options?.includeArchived ?? false);
  }

  async setAlertWindowDays(
    principal: AuthenticatedPrincipal,
    requestId: string,
    days: number,
    requestedUnitId?: string,
  ): Promise<number> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    return this.repository.setAlertWindowDaysWithAudit(unitId, days, getNow().toISOString(), {
      actorUserId: principal.userId,
      actorUnitId: principal.unitId,
      requestId,
      action: 'vendor_certificate:set_alert_window',
      resourceType: 'unit_certificate_settings',
      resourceId: unitId,
      outcome: 'success',
      metadata: {unitId, alertWindowDays: days},
    });
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: VendorCertificateBodyValues,
    requestedUnitId?: string,
  ): Promise<VendorCertificateRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    if (input.contactId) {
      const exists = await this.repository.contactExistsInUnit(unitId, input.contactId);
      if (!exists) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'הספק המקושר אינו קיים ביחידה.');
      }
    }
    const certId = `cert-${crypto.randomUUID().slice(0, 8)}`;
    return this.repository.createWithAudit(
      {
        certId,
        unitId,
        vendorName: input.vendorName,
        contactId: input.contactId,
        linkedEquipmentIds: input.linkedEquipmentIds,
        certificateType: input.certificateType,
        certificateNumber: input.certificateNumber,
        issuedIso: input.issuedIso,
        expiresIso: input.expiresIso,
        notes: input.notes,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'vendor_certificate:create',
        resourceType: 'vendor_certificate',
        resourceId: certId,
        outcome: 'success',
        metadata: {unitId, certificateNumber: input.certificateNumber},
      },
    );
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    certId: string,
    input: VendorCertificateBodyValues,
    requestedUnitId?: string,
  ): Promise<VendorCertificateRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, certId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'אישור הספק המבוקש לא נמצא.');
    }
    if (input.contactId) {
      const exists = await this.repository.contactExistsInUnit(unitId, input.contactId);
      if (!exists) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'הספק המקושר אינו קיים ביחידה.');
      }
    }
    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        certId,
        vendorName: input.vendorName,
        contactId: input.contactId,
        linkedEquipmentIds: input.linkedEquipmentIds,
        certificateType: input.certificateType,
        certificateNumber: input.certificateNumber,
        issuedIso: input.issuedIso,
        expiresIso: input.expiresIso,
        notes: input.notes,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'vendor_certificate:update',
        resourceType: 'vendor_certificate',
        resourceId: certId,
        outcome: 'success',
        metadata: {unitId, certificateNumber: input.certificateNumber},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'אישור הספק המבוקש לא נמצא.');
    }
    return updated;
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    certId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<VendorCertificateRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, certId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'אישור הספק המבוקש לא נמצא.');
    }
    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        certId,
        isArchived,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'vendor_certificate:archive' : 'vendor_certificate:restore',
        resourceType: 'vendor_certificate',
        resourceId: certId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'אישור הספק המבוקש לא נמצא.');
    }
    return updated;
  }

  async verify(
    principal: AuthenticatedPrincipal,
    requestId: string,
    certId: string,
    requestedUnitId?: string,
  ): Promise<VendorCertificateRecord> {
    if (!canVerifyVendorCertificate(principal.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'רק מנהל תחום או מנהל מערכת מורשים לאמת אישור ספק.');
    }
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, certId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'אישור הספק המבוקש לא נמצא.');
    }
    const verified = await this.repository.verifyWithAudit(
      {
        unitId,
        certId,
        verifiedByUserId: principal.userId,
        verifiedRole: principal.role,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'vendor_certificate:verify',
        resourceType: 'vendor_certificate',
        resourceId: certId,
        outcome: 'success',
        metadata: {unitId, certificateNumber: existing.certificateNumber},
      },
    );
    if (!verified) {
      throw new ApiError(404, 'NOT_FOUND', 'אישור הספק המבוקש לא נמצא.');
    }
    return verified;
  }
}
