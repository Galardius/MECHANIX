import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {KnowledgeEntryFormValues} from '../../shared/schemas/operations';
import type {KnowledgeEntry} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1KnowledgeRepository} from '../repositories/knowledgeRepository';
import {isUniqueConstraintError} from '../repositories/normalize';

export class KnowledgeService {
  constructor(private readonly repository: D1KnowledgeRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean; readonly q?: string},
  ): Promise<readonly KnowledgeEntry[]> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.list(unitId, options?.includeArchived ?? false, options?.q);
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: KnowledgeEntryFormValues,
    requestedUnitId?: string,
  ): Promise<KnowledgeEntry> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const shortId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const docId = `kb-${shortId.toLowerCase()}`;
    const code = input.kind === 'fault' ? `FLT-${shortId}` : `KB-${shortId}`;
    try {
      return await this.repository.createWithAudit(
        {
          docId,
          unitId,
          code,
          kind: input.kind,
          title: input.title,
          errorCode: input.errorCode,
          equipmentFamily: input.equipmentFamily,
          relatedModel: input.relatedModel,
          linkedEquipmentIds: input.linkedEquipmentIds,
          summary: input.summary,
          symptoms: input.symptoms,
          possibleCauses: input.possibleCauses,
          diagnosticSteps: input.diagnosticSteps,
          resolutionInstructions: input.resolutionInstructions,
          parts: input.parts,
          documentReferences: input.documentReferences,
          nowIso: getNow().toISOString(),
        },
        {
          actorUserId: principal.userId,
          actorUnitId: principal.unitId,
          requestId,
          action: 'knowledge:create',
          resourceType: 'knowledge_entry',
          resourceId: docId,
          outcome: 'success',
          metadata: {unitId, code, kind: input.kind},
        },
      );
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'CONFLICT', 'קוד רשומת ידע כפול ביחידה.');
      }
      throw err;
    }
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    docId: string,
    input: KnowledgeEntryFormValues,
    requestedUnitId?: string,
  ): Promise<KnowledgeEntry> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, docId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'רשומת הידע המבוקשת לא נמצאה.');
    }
    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        docId,
        kind: input.kind,
        title: input.title,
        errorCode: input.errorCode,
        equipmentFamily: input.equipmentFamily,
        relatedModel: input.relatedModel,
        linkedEquipmentIds: input.linkedEquipmentIds,
        summary: input.summary,
        symptoms: input.symptoms,
        possibleCauses: input.possibleCauses,
        diagnosticSteps: input.diagnosticSteps,
        resolutionInstructions: input.resolutionInstructions,
        parts: input.parts,
        documentReferences: input.documentReferences,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'knowledge:update',
        resourceType: 'knowledge_entry',
        resourceId: docId,
        outcome: 'success',
        metadata: {unitId, code: existing.code},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'רשומת הידע המבוקשת לא נמצאה.');
    }
    return updated;
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    docId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<KnowledgeEntry> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const existing = await this.repository.findById(unitId, docId);
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'רשומת הידע המבוקשת לא נמצאה.');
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
        action: isArchived ? 'knowledge:archive' : 'knowledge:restore',
        resourceType: 'knowledge_entry',
        resourceId: docId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'רשומת הידע המבוקשת לא נמצאה.');
    }
    return updated;
  }
}
