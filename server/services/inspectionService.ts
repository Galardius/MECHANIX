import {addCalendarDaysIso, getNow} from '../../shared/domain/clock';
import {evaluateInspectionCompletion} from '../../shared/domain/inspectionRules';
import {computeNextDueIso} from '../../shared/domain/maintenanceSchedule';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {InspectionTemplateFormValues} from '../../shared/schemas/operations';
import type {
  InspectionItemValue,
  InspectionResponseSnapshot,
  InspectionTemplate,
  SignedInspectionLogEntry,
} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1InspectionRepository} from '../repositories/inspectionRepository';

export interface SubmitInspectionRequestInput {
  readonly eqId: string;
  readonly templateId: string;
  readonly schedId?: string;
  readonly inspectionDate: string;
  readonly technicianName?: string;
  readonly signatureName: string;
  readonly generalNotes?: string;
  readonly itemsSnapshot: readonly {
    readonly index: number;
    readonly section?: string;
    readonly label: string;
    readonly isMandatory?: boolean;
    readonly isCritical?: boolean;
    readonly value: InspectionItemValue;
    readonly note?: string;
  }[];
}

export class InspectionService {
  constructor(private readonly repository: D1InspectionRepository) {}

  async listTemplates(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean},
  ): Promise<readonly InspectionTemplate[]> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.listTemplates(unitId, options?.includeArchived ?? false);
  }

  async createTemplate(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: InspectionTemplateFormValues,
    requestedUnitId?: string,
  ): Promise<InspectionTemplate> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const templateId = `tpl-${crypto.randomUUID().slice(0, 8)}`;
    const items = input.items.map((item, idx) => ({
      index: idx,
      section: item.section,
      label: item.label.trim(),
      isMandatory: item.isMandatory,
      isCritical: item.isCritical,
    }));
    return this.repository.createTemplateWithAudit(
      {
        templateId,
        unitId,
        title: input.title,
        model: input.model,
        equipmentFamily: input.equipmentFamily,
        requireNaJustification: input.requireNaJustification,
        items,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'inspection_template:create',
        resourceType: 'inspection_template',
        resourceId: templateId,
        outcome: 'success',
        metadata: {unitId, version: 1, itemCount: items.length},
      },
    );
  }

  async updateTemplate(
    principal: AuthenticatedPrincipal,
    requestId: string,
    templateId: string,
    input: InspectionTemplateFormValues,
    requestedUnitId?: string,
  ): Promise<InspectionTemplate> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findTemplateById(unitId, templateId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'תבנית הביקורת המבוקשת לא נמצאה.');
    }
    const nextVersion = (current.version ?? 1) + 1;
    const items = input.items.map((item, idx) => ({
      index: idx,
      section: item.section,
      label: item.label.trim(),
      isMandatory: item.isMandatory,
      isCritical: item.isCritical,
    }));
    const updated = await this.repository.updateTemplateWithAudit(
      {
        unitId,
        templateId,
        nextVersion,
        title: input.title,
        model: input.model,
        equipmentFamily: input.equipmentFamily,
        requireNaJustification: input.requireNaJustification,
        items,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'inspection_template:update',
        resourceType: 'inspection_template',
        resourceId: templateId,
        outcome: 'success',
        metadata: {unitId, version: nextVersion, itemCount: items.length},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'תבנית הביקורת המבוקשת לא נמצאה.');
    }
    return updated;
  }

  async setTemplateArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    templateId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<InspectionTemplate> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findTemplateById(unitId, templateId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'תבנית הביקורת המבוקשת לא נמצאה.');
    }
    const updated = await this.repository.setTemplateArchivedWithAudit(
      {unitId, templateId, isArchived, nowIso: getNow().toISOString()},
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'inspection_template:archive' : 'inspection_template:restore',
        resourceType: 'inspection_template',
        resourceId: templateId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'תבנית הביקורת המבוקשת לא נמצאה.');
    }
    return updated;
  }

  async listSignedInspections(
    principal: AuthenticatedPrincipal,
    requestedUnitId?: string,
  ): Promise<readonly SignedInspectionLogEntry[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    return this.repository.listSignedInspections(unitId);
  }

  async submitSignedInspection(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: SubmitInspectionRequestInput,
    requestedUnitId?: string,
  ): Promise<SignedInspectionLogEntry> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const eqCtx = await this.repository.findEquipmentContext(unitId, input.eqId);
    if (!eqCtx || !eqCtx.isActive) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד הפעילה ${input.eqId} לא נמצאה ביחידה.`);
    }

    const template = await this.repository.findTemplateById(unitId, input.templateId);
    if (!template || template.isArchived) {
      throw new ApiError(404, 'NOT_FOUND', 'תבנית הביקורת הפעילה לא נמצאה ביחידה.');
    }

    let nextScheduleUpdate: {
      readonly schedId: string;
      readonly lastCompletedIso: string;
      readonly nextDueIso: string;
    } | null = null;

    if (input.schedId) {
      const sched = await this.repository.findScheduleContext(unitId, input.schedId);
      if (!sched || sched.isArchived) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'התזמון שצורף אינו קיים או שאינו פעיל.');
      }
      if (sched.eqId !== input.eqId) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'התזמון שצורף אינו משויך לציוד שנבחר.');
      }
      const computedNext = computeNextDueIso(
        sched.frequency,
        sched.policy,
        sched.nextDueIso,
        input.inspectionDate,
      );
      nextScheduleUpdate = {
        schedId: sched.schedId,
        lastCompletedIso: input.inspectionDate,
        nextDueIso: computedNext ?? sched.nextDueIso,
      };
    }

    // Re-evaluate strictly against authoritative server template (blocks all-NA, mandatory/critical, NA notes)
    const answers = input.itemsSnapshot.map((a) => ({
      index: a.index,
      value: a.value,
      note: a.note ?? '',
    }));
    const evaluation = evaluateInspectionCompletion(template, answers);
    if (!evaluation.canComplete || !evaluation.result) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        evaluation.blockingReasons[0] ?? 'לא ניתן להשלים ולחתום על הביקורת.',
        {blockingReasons: evaluation.blockingReasons},
      );
    }

    // Persist authoritative template snapshot fields alongside responses
    const answerByIndex = new Map(answers.map((a) => [a.index, a]));
    const itemsSnapshot: InspectionResponseSnapshot[] = template.items.map((item) => {
      const ans = answerByIndex.get(item.index);
      return {
        index: item.index,
        section: item.section,
        label: item.label,
        isMandatory: item.isMandatory,
        isCritical: item.isCritical,
        value: ans?.value ?? '',
        note: ans?.note?.trim() || undefined,
      };
    });

    const inspectionId = `INSP-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = getNow().toISOString();
    const failedCount = evaluation.failedIndices.length;

    const failedSummary =
      failedCount > 0
        ? itemsSnapshot
            .filter((i) => i.value === 'fail')
            .map((i) => `${i.label}${i.note ? ` (${i.note})` : ''}`)
            .join('; ')
        : undefined;

    const correctiveAction =
      evaluation.result === 'passed_with_issues'
        ? {
            actionId: `CA-${crypto.randomUUID().slice(0, 8)}`,
            alertId: `AL-${crypto.randomUUID().slice(0, 8)}`,
            title: `ליקוי מביקורת: ${eqCtx.name} (${eqCtx.eqId})`,
            description: failedSummary
              ? `נמצאו ${failedCount} סעיפים שנכשלו: ${failedSummary}`
              : `נמצאו ${failedCount} סעיפים שנכשלו בביקורת חתומה (${inspectionId}).`,
            dueIso: addCalendarDaysIso(input.inspectionDate, 7),
          }
        : undefined;

    return this.repository.submitSignedInspectionAtomic({
      inspectionId,
      unitId,
      eqId: eqCtx.eqId,
      eqName: eqCtx.name,
      locationLabel: [eqCtx.building, eqCtx.department].filter(Boolean).join(' · '),
      templateId: template.templateId,
      templateTitleSnapshot: template.title,
      templateVersion: template.version ?? 1,
      schedId: input.schedId ?? null,
      nextScheduleUpdate,
      inspectionDate: input.inspectionDate,
      actorUserId: principal.userId,
      actorFullName: principal.fullName,
      actorRole: principal.role,
      signatureName: input.signatureName,
      result: evaluation.result,
      failedItemsCount: failedCount,
      itemsSnapshot,
      generalNotes: input.generalNotes,
      correctiveAction,
      nowIso,
      audit: {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'inspection:sign',
        resourceType: 'signed_inspection',
        resourceId: inspectionId,
        outcome: 'success',
        metadata: {
          unitId,
          eqId: eqCtx.eqId,
          templateId: template.templateId,
          templateVersion: template.version ?? 1,
          schedId: input.schedId ?? null,
          result: evaluation.result,
          failedItemsCount: failedCount,
          correctiveActionId: correctiveAction?.actionId ?? null,
        },
      },
    });
  }
}
