import type {BatchItem} from 'drizzle-orm/batch';
import {and, desc, eq} from 'drizzle-orm';
import type {
  InspectionModel,
  InspectionResponseSnapshot,
  InspectionResult,
  InspectionTemplate,
  InspectionTemplateItem,
  MaintenanceFrequency,
  SchedulingPolicy,
  SignatureStatus,
  SignedInspectionLogEntry,
} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {
  auditLogs,
  correctiveActionHistory,
  correctiveActions,
  equipment,
  inspectionTemplates,
  locations,
  maintenanceSchedules,
  operationalAlerts,
  signedInspections,
  users,
} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {executeBatch, normalizeOptionalText} from './normalize';
import type {AuditLogInput} from './types';

interface StoredTemplatePayload {
  readonly requireNaJustification: boolean;
  readonly items: readonly InspectionTemplateItem[];
}

function parseTemplatePayload(raw: string): StoredTemplatePayload {
  try {
    const parsed = JSON.parse(raw) as Partial<StoredTemplatePayload>;
    return {
      requireNaJustification: Boolean(parsed.requireNaJustification),
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch {
    return {requireNaJustification: false, items: []};
  }
}

function mapTemplateRow(row: typeof inspectionTemplates.$inferSelect): InspectionTemplate {
  const payload = parseTemplatePayload(row.itemsJson);
  const items = payload.items.map((item, idx) => ({
    index: typeof item.index === 'number' ? item.index : idx,
    section: item.section,
    label: item.label,
    isMandatory: Boolean(item.isMandatory),
    isCritical: Boolean(item.isCritical),
  }));
  return {
    templateId: row.templateId,
    title: row.title,
    model: row.model === 'fleet_round' ? 'fleet_round' : 'single_equipment',
    equipmentFamily: row.equipmentFamily ?? undefined,
    version: row.version,
    requireNaJustification: payload.requireNaJustification,
    mandatoryItemIndices: items.filter((i) => i.isMandatory).map((i) => i.index),
    criticalItemIndices: items.filter((i) => i.isCritical).map((i) => i.index),
    items,
    isDemoTemplate: true,
    isArchived: row.isArchived,
    archivedAtIso: row.isArchived ? row.updatedAt : undefined,
    updatedAtIso: row.updatedAt,
  };
}

function parseItemsSnapshot(raw: string): readonly InspectionResponseSnapshot[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as InspectionResponseSnapshot[]) : [];
  } catch {
    return [];
  }
}

export class D1InspectionRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async listTemplates(unitId: string, includeArchived = false): Promise<readonly InspectionTemplate[]> {
    const conditions = [eq(inspectionTemplates.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(inspectionTemplates.isArchived, false));
    }
    const rows = await this.db
      .select()
      .from(inspectionTemplates)
      .where(and(...conditions))
      .orderBy(desc(inspectionTemplates.updatedAt));
    return rows.map(mapTemplateRow);
  }

  async findTemplateById(unitId: string, templateId: string): Promise<InspectionTemplate | null> {
    const rows = await this.db
      .select()
      .from(inspectionTemplates)
      .where(
        and(eq(inspectionTemplates.unitId, unitId), eq(inspectionTemplates.templateId, templateId)),
      )
      .limit(1);
    return rows[0] ? mapTemplateRow(rows[0]) : null;
  }

  async createTemplateWithAudit(
    input: {
      readonly templateId: string;
      readonly unitId: string;
      readonly title: string;
      readonly model: InspectionModel;
      readonly equipmentFamily?: string;
      readonly requireNaJustification: boolean;
      readonly items: readonly InspectionTemplateItem[];
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<InspectionTemplate> {
    const itemsJson = JSON.stringify({
      requireNaJustification: input.requireNaJustification,
      items: input.items,
    });
    await this.db.batch([
      this.db.insert(inspectionTemplates).values({
        templateId: input.templateId,
        unitId: input.unitId,
        title: input.title.trim(),
        model: input.model,
        equipmentFamily: normalizeOptionalText(input.equipmentFamily),
        version: 1,
        itemsJson,
        isArchived: false,
        createdAt: input.nowIso,
        updatedAt: input.nowIso,
      }),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    const created = await this.findTemplateById(input.unitId, input.templateId);
    if (!created) {
      throw new Error('Failed to load created inspection template');
    }
    return created;
  }

  async updateTemplateWithAudit(
    input: {
      readonly unitId: string;
      readonly templateId: string;
      readonly nextVersion: number;
      readonly title: string;
      readonly model: InspectionModel;
      readonly equipmentFamily?: string;
      readonly requireNaJustification: boolean;
      readonly items: readonly InspectionTemplateItem[];
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<InspectionTemplate | null> {
    const itemsJson = JSON.stringify({
      requireNaJustification: input.requireNaJustification,
      items: input.items,
    });
    await this.db.batch([
      this.db
        .update(inspectionTemplates)
        .set({
          title: input.title.trim(),
          model: input.model,
          equipmentFamily: normalizeOptionalText(input.equipmentFamily),
          version: input.nextVersion,
          itemsJson,
          updatedAt: input.nowIso,
        })
        .where(
          and(
            eq(inspectionTemplates.unitId, input.unitId),
            eq(inspectionTemplates.templateId, input.templateId),
          ),
        ),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findTemplateById(input.unitId, input.templateId);
  }

  async setTemplateArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly templateId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<InspectionTemplate | null> {
    await this.db.batch([
      this.db
        .update(inspectionTemplates)
        .set({isArchived: input.isArchived, updatedAt: input.nowIso})
        .where(
          and(
            eq(inspectionTemplates.unitId, input.unitId),
            eq(inspectionTemplates.templateId, input.templateId),
          ),
        ),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findTemplateById(input.unitId, input.templateId);
  }

  async listSignedInspections(unitId: string): Promise<readonly SignedInspectionLogEntry[]> {
    const rows = await this.db
      .select({
        inspectionId: signedInspections.inspectionId,
        eqId: signedInspections.eqId,
        eqName: equipment.name,
        building: locations.building,
        department: locations.department,
        templateId: signedInspections.templateId,
        templateTitleSnapshot: signedInspections.templateTitleSnapshot,
        templateVersion: signedInspections.templateVersion,
        schedId: signedInspections.schedId,
        inspectionDate: signedInspections.inspectionDate,
        technicianName: users.fullName,
        signatureName: signedInspections.signatureName,
        result: signedInspections.result,
        signatureStatus: signedInspections.signatureStatus,
        failedItemsCount: signedInspections.failedItemsCount,
        generalNotes: signedInspections.generalNotes,
        itemsSnapshotJson: signedInspections.itemsSnapshotJson,
        signedAt: signedInspections.signedAt,
        correctiveActionId: correctiveActions.actionId,
      })
      .from(signedInspections)
      .innerJoin(
        equipment,
        and(eq(signedInspections.eqId, equipment.eqId), eq(signedInspections.unitId, equipment.unitId)),
      )
      .innerJoin(
        locations,
        and(eq(equipment.locationId, locations.locationId), eq(equipment.unitId, locations.unitId)),
      )
      .innerJoin(users, eq(signedInspections.technicianUserId, users.userId))
      .leftJoin(
        correctiveActions,
        and(
          eq(correctiveActions.sourceInspectionId, signedInspections.inspectionId),
          eq(correctiveActions.unitId, signedInspections.unitId),
        ),
      )
      .where(eq(signedInspections.unitId, unitId))
      .orderBy(desc(signedInspections.signedAt), desc(signedInspections.inspectionId));

    return rows.map((row) => ({
      inspectionId: row.inspectionId,
      eqId: row.eqId,
      eqName: row.eqName,
      locationLabel: [row.building, row.department].filter(Boolean).join(' · '),
      templateId: row.templateId,
      templateTitle: row.templateTitleSnapshot,
      templateVersion: row.templateVersion,
      schedId: row.schedId ?? undefined,
      inspectionDate: row.inspectionDate,
      technicianName: row.technicianName,
      signatureName: row.signatureName,
      result: row.result === 'passed_with_issues' ? 'passed_with_issues' : 'passed',
      signatureStatus: row.signatureStatus as SignatureStatus,
      failedItemsCount: row.failedItemsCount,
      generalNotes: row.generalNotes ?? undefined,
      itemsSnapshot: parseItemsSnapshot(row.itemsSnapshotJson),
      correctiveActionId: row.correctiveActionId ?? undefined,
      signedAtIso: row.signedAt,
    }));
  }

  async findEquipmentContext(
    unitId: string,
    eqId: string,
  ): Promise<{eqId: string; name: string; building: string; department: string; isActive: boolean} | null> {
    const rows = await this.db
      .select({
        eqId: equipment.eqId,
        name: equipment.name,
        building: locations.building,
        department: locations.department,
        isActive: equipment.isActive,
      })
      .from(equipment)
      .innerJoin(
        locations,
        and(eq(equipment.locationId, locations.locationId), eq(equipment.unitId, locations.unitId)),
      )
      .where(and(eq(equipment.unitId, unitId), eq(equipment.eqId, eqId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findScheduleContext(
    unitId: string,
    schedId: string,
  ): Promise<{
    schedId: string;
    eqId: string;
    frequency: MaintenanceFrequency;
    policy: SchedulingPolicy;
    anchorIso: string;
    nextDueIso: string;
    isArchived: boolean;
  } | null> {
    const rows = await this.db
      .select({
        schedId: maintenanceSchedules.schedId,
        eqId: maintenanceSchedules.eqId,
        frequency: maintenanceSchedules.frequency,
        policy: maintenanceSchedules.policy,
        anchorIso: maintenanceSchedules.anchorIso,
        nextDueIso: maintenanceSchedules.nextDueIso,
        isArchived: maintenanceSchedules.isArchived,
      })
      .from(maintenanceSchedules)
      .where(and(eq(maintenanceSchedules.unitId, unitId), eq(maintenanceSchedules.schedId, schedId)))
      .limit(1);
    if (!rows[0]) return null;
    return {
      ...rows[0],
      frequency: rows[0].frequency as MaintenanceFrequency,
      policy: rows[0].policy === 'floating' ? 'floating' : 'fixed_calendar',
    };
  }

  /**
   * Single atomic D1 batch for signing an inspection.
   * NEVER updates equipment.status (Return to Service is strictly separate).
   */
  async submitSignedInspectionAtomic(input: {
    readonly inspectionId: string;
    readonly unitId: string;
    readonly eqId: string;
    readonly eqName: string;
    readonly locationLabel: string;
    readonly templateId: string;
    readonly templateTitleSnapshot: string;
    readonly templateVersion: number;
    readonly schedId: string | null;
    readonly nextScheduleUpdate: {
      readonly schedId: string;
      readonly lastCompletedIso: string;
      readonly nextDueIso: string;
    } | null;
    readonly inspectionDate: string;
    readonly actorUserId: string;
    readonly actorFullName: string;
    readonly actorRole: string;
    readonly signatureName: string;
    readonly result: InspectionResult;
    readonly failedItemsCount: number;
    readonly itemsSnapshot: readonly InspectionResponseSnapshot[];
    readonly generalNotes?: string;
    readonly correctiveAction?: {
      readonly actionId: string;
      readonly alertId: string;
      readonly title: string;
      readonly description: string;
      readonly dueIso: string;
    };
    readonly nowIso: string;
    readonly audit: AuditLogInput;
  }): Promise<SignedInspectionLogEntry> {
    const batchOps: BatchItem<'sqlite'>[] = [
      this.db.insert(signedInspections).values({
        inspectionId: input.inspectionId,
        unitId: input.unitId,
        eqId: input.eqId,
        templateId: input.templateId,
        schedId: input.schedId,
        templateTitleSnapshot: input.templateTitleSnapshot,
        templateVersion: input.templateVersion,
        inspectionDate: input.inspectionDate,
        technicianUserId: input.actorUserId,
        signatureName: input.signatureName.trim(),
        result: input.result,
        signatureStatus: 'signed_and_filed',
        failedItemsCount: input.failedItemsCount,
        itemsSnapshotJson: JSON.stringify(input.itemsSnapshot),
        generalNotes: normalizeOptionalText(input.generalNotes),
        signedAt: input.nowIso,
      }),
    ];

    if (input.nextScheduleUpdate) {
      batchOps.push(
        this.db
          .update(maintenanceSchedules)
          .set({
            lastCompletedIso: input.nextScheduleUpdate.lastCompletedIso,
            nextDueIso: input.nextScheduleUpdate.nextDueIso,
            updatedAt: input.nowIso,
          })
          .where(
            and(
              eq(maintenanceSchedules.unitId, input.unitId),
              eq(maintenanceSchedules.schedId, input.nextScheduleUpdate.schedId),
            ),
          ),
      );
    }

    if (input.correctiveAction) {
      const ca = input.correctiveAction;
      batchOps.push(
        this.db.insert(correctiveActions).values({
          actionId: ca.actionId,
          unitId: input.unitId,
          eqId: input.eqId,
          sourceInspectionId: input.inspectionId,
          title: ca.title,
          description: ca.description,
          severity: 'high',
          status: 'open',
          dueIso: ca.dueIso,
          reportedByUserId: input.actorUserId,
          assigneeName: input.actorFullName,
          resolutionNotes: null,
          closedByUserId: null,
          closedAt: null,
          linkedAlertId: ca.alertId,
          createdAt: input.nowIso,
          updatedAt: input.nowIso,
        }),
        this.db.insert(correctiveActionHistory).values({
          historyId: `hist-${crypto.randomUUID().slice(0, 8)}`,
          actionId: ca.actionId,
          actorUserId: input.actorUserId,
          actorRole: input.actorRole,
          actionLabel: 'פתיחת פעולה מתקנת מביקורת עם ליקויים',
          note: ca.description,
          createdAt: input.nowIso,
        }),
        this.db.insert(operationalAlerts).values({
          alertId: ca.alertId,
          unitId: input.unitId,
          severity: 'error',
          title: ca.title,
          detail: ca.description,
          targetRoute: '/tasks',
          eqId: input.eqId,
          sourceActionId: ca.actionId,
          isResolved: false,
          createdAt: input.nowIso,
        }),
      );
    }

    batchOps.push(this.db.insert(auditLogs).values(buildAuditLogInsertValues(input.audit)));

    await executeBatch(this.db, batchOps);

    return {
      inspectionId: input.inspectionId,
      eqId: input.eqId,
      eqName: input.eqName,
      locationLabel: input.locationLabel,
      templateId: input.templateId,
      templateTitle: input.templateTitleSnapshot,
      templateVersion: input.templateVersion,
      schedId: input.schedId ?? undefined,
      inspectionDate: input.inspectionDate,
      technicianName: input.actorFullName,
      signatureName: input.signatureName.trim(),
      result: input.result,
      signatureStatus: 'signed_and_filed',
      failedItemsCount: input.failedItemsCount,
      generalNotes: normalizeOptionalText(input.generalNotes) ?? undefined,
      itemsSnapshot: input.itemsSnapshot,
      correctiveActionId: input.correctiveAction?.actionId,
      signedAtIso: input.nowIso,
    };
  }
}
