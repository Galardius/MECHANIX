import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {TechnicalDocumentFormValues} from '../../shared/schemas/documents';
import type {TechnicalDocumentRecord} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {
  D1TechnicalDocumentRepository,
  type TechnicalDocumentWriteInput,
} from '../repositories/documentRepository';

/** Mirrors DemoDocumentStorageAdapter.buildObjectKey (src/services/documentStorage.ts). */
function buildStorageObjectKey(unitId: string, docId: string, fileName: string): string {
  const cleanUnit = unitId.replace(/[^A-Za-z0-9_-]/g, '') || 'unit';
  const cleanDoc = docId.replace(/[^A-Za-z0-9_-]/g, '') || 'doc';
  const cleanName =
    fileName
      .trim()
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/_{2,}/g, '_')
      .slice(0, 120) || 'document.bin';
  return `units/${cleanUnit}/documents/${cleanDoc}/${cleanName}`;
}

export class DocumentService {
  constructor(private readonly repository: D1TechnicalDocumentRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean; readonly q?: string},
  ): Promise<readonly TechnicalDocumentRecord[]> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.list(unitId, options?.includeArchived ?? false, options?.q);
  }

  /**
   * Applies the demo store's referential validations and derivations:
   * linked equipment must exist and be active in the unit, a linked contact
   * must exist in the unit, and supplierName falls back to the contact's
   * department/vendor label when not provided explicitly.
   */
  private async resolveWriteInput(
    unitId: string,
    docId: string,
    input: TechnicalDocumentFormValues,
    existing?: TechnicalDocumentRecord,
  ): Promise<TechnicalDocumentWriteInput> {
    const linkedEquipmentIds = Array.from(new Set(input.linkedEquipmentIds));
    const missingEq = await this.repository.findMissingEquipmentId(unitId, linkedEquipmentIds);
    if (missingEq) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `הציוד המשויך (${missingEq}) אינו קיים בקטלוג.`,
      );
    }

    let linkedContact: {readonly departmentOrVendor: string} | null = null;
    if (input.linkedContactId) {
      linkedContact = await this.repository.findContactInUnit(unitId, input.linkedContactId);
      if (!linkedContact) {
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          'הספק / איש הקשר המשויך אינו קיים במאגר.',
        );
      }
    }

    const fileName = input.fileName;
    return {
      title: input.title,
      category: input.category,
      referenceCode: input.referenceCode,
      version: input.version,
      documentDateIso: input.documentDateIso,
      description: input.description,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      linkedContactId: input.linkedContactId,
      supplierName: input.supplierName ?? linkedContact?.departmentOrVendor,
      externalUrl: input.externalUrl,
      storageProvider: fileName
        ? existing?.storageProvider === 'r2'
          ? 'r2'
          : 'r2_pending'
        : 'none',
      storageObjectKey: fileName
        ? (existing?.storageObjectKey ?? buildStorageObjectKey(unitId, docId, fileName))
        : undefined,
      fileName,
    };
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: TechnicalDocumentFormValues,
    requestedUnitId?: string,
  ): Promise<TechnicalDocumentRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const docId = `tdoc-${crypto.randomUUID().slice(0, 8)}`;
    const document = await this.resolveWriteInput(unitId, docId, input);
    return this.repository.createWithAudit(
      {
        docId,
        unitId,
        document,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'document:create',
        resourceType: 'technical_document',
        resourceId: docId,
        outcome: 'success',
        metadata: {unitId, category: input.category},
      },
    );
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    docId: string,
    input: TechnicalDocumentFormValues,
    requestedUnitId?: string,
  ): Promise<TechnicalDocumentRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, docId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'המסמך הטכני המבוקש לא נמצא.');
    }
    const document = await this.resolveWriteInput(unitId, docId, input, existing);
    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        docId,
        document,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'document:update',
        resourceType: 'technical_document',
        resourceId: docId,
        outcome: 'success',
        metadata: {unitId, category: input.category},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'המסמך הטכני המבוקש לא נמצא.');
    }
    return updated;
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    docId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<TechnicalDocumentRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, docId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'המסמך הטכני המבוקש לא נמצא.');
    }
    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        docId,
        isArchived,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'document:archive' : 'document:restore',
        resourceType: 'technical_document',
        resourceId: docId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'המסמך הטכני המבוקש לא נמצא.');
    }
    return updated;
  }
}
