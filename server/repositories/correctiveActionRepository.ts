import type {BatchItem} from 'drizzle-orm/batch';
import {and, asc, desc, eq, inArray} from 'drizzle-orm';
import type {
  CorrectiveActionHistoryEntry,
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  EquipmentOperationalStatus,
  ReturnToServiceRecord,
  UserRole,
} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {
  auditLogs,
  correctiveActionHistory,
  correctiveActions,
  equipment,
  locations,
  operationalAlerts,
  returnToServiceLogs,
  users,
} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {executeBatch, normalizeOptionalText} from './normalize';
import type {AuditLogInput} from './types';

export class D1CorrectiveActionRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(unitId: string): Promise<readonly CorrectiveActionRecord[]> {
    const rows = await this.db
      .select({
        actionId: correctiveActions.actionId,
        sourceInspectionId: correctiveActions.sourceInspectionId,
        eqId: correctiveActions.eqId,
        eqName: equipment.name,
        building: locations.building,
        department: locations.department,
        title: correctiveActions.title,
        description: correctiveActions.description,
        severity: correctiveActions.severity,
        status: correctiveActions.status,
        createdAt: correctiveActions.createdAt,
        dueIso: correctiveActions.dueIso,
        reportedBy: users.fullName,
        assigneeName: correctiveActions.assigneeName,
        linkedAlertId: correctiveActions.linkedAlertId,
        resolutionNotes: correctiveActions.resolutionNotes,
        closedByUserId: correctiveActions.closedByUserId,
        closedAt: correctiveActions.closedAt,
      })
      .from(correctiveActions)
      .innerJoin(
        equipment,
        and(eq(correctiveActions.eqId, equipment.eqId), eq(correctiveActions.unitId, equipment.unitId)),
      )
      .innerJoin(
        locations,
        and(eq(equipment.locationId, locations.locationId), eq(equipment.unitId, locations.unitId)),
      )
      .innerJoin(users, eq(correctiveActions.reportedByUserId, users.userId))
      .where(eq(correctiveActions.unitId, unitId))
      .orderBy(desc(correctiveActions.createdAt));

    if (rows.length === 0) return [];

    const actionIds = rows.map((r) => r.actionId);
    const closerIds = Array.from(
      new Set(rows.map((r) => r.closedByUserId).filter((v): v is string => Boolean(v))),
    );

    const historyRows = await this.db
      .select({
        actionId: correctiveActionHistory.actionId,
        timestampIso: correctiveActionHistory.createdAt,
        actorName: users.fullName,
        actorRole: correctiveActionHistory.actorRole,
        action: correctiveActionHistory.actionLabel,
        note: correctiveActionHistory.note,
      })
      .from(correctiveActionHistory)
      .innerJoin(users, eq(correctiveActionHistory.actorUserId, users.userId))
      .where(inArray(correctiveActionHistory.actionId, actionIds))
      .orderBy(asc(correctiveActionHistory.createdAt));

    const historyByAction = new Map<string, CorrectiveActionHistoryEntry[]>();
    for (const h of historyRows) {
      const list = historyByAction.get(h.actionId) ?? [];
      list.push({
        timestampIso: h.timestampIso,
        actorName: h.actorName,
        actorRole: h.actorRole as UserRole,
        action: h.action,
        note: h.note ?? undefined,
      });
      historyByAction.set(h.actionId, list);
    }

    const closers =
      closerIds.length > 0
        ? await this.db
            .select({userId: users.userId, fullName: users.fullName, roleId: users.roleId})
            .from(users)
            .where(inArray(users.userId, closerIds))
        : [];
    const closerMap = new Map(closers.map((u) => [u.userId, u]));

    return rows.map((row) => {
      const closer = row.closedByUserId ? closerMap.get(row.closedByUserId) : undefined;
      return {
        actionId: row.actionId,
        sourceInspectionId: row.sourceInspectionId ?? undefined,
        eqId: row.eqId,
        eqName: row.eqName,
        locationLabel: [row.building, row.department].filter(Boolean).join(' · '),
        title: row.title,
        description: row.description,
        severity: row.severity as 'high' | 'medium' | 'low',
        status: row.status as CorrectiveActionStatus,
        createdIso: row.createdAt,
        dueIso: row.dueIso,
        reportedBy: row.reportedBy,
        assigneeName: row.assigneeName,
        linkedAlertId: row.linkedAlertId ?? undefined,
        resolutionNotes: row.resolutionNotes ?? undefined,
        history: historyByAction.get(row.actionId) ?? [],
        closureApprovedBy: closer?.fullName,
        closureApprovedRole: closer ? (closer.roleId as UserRole) : undefined,
        closedAtIso: row.closedAt ?? undefined,
      };
    });
  }

  async findById(unitId: string, actionId: string): Promise<CorrectiveActionRecord | null> {
    const all = await this.list(unitId);
    return all.find((a) => a.actionId === actionId) ?? null;
  }

  async findEquipmentContext(
    unitId: string,
    eqId: string,
  ): Promise<{
    eqId: string;
    name: string;
    status: EquipmentOperationalStatus;
    isActive: boolean;
    building: string;
    department: string;
  } | null> {
    const rows = await this.db
      .select({
        eqId: equipment.eqId,
        name: equipment.name,
        status: equipment.status,
        isActive: equipment.isActive,
        building: locations.building,
        department: locations.department,
      })
      .from(equipment)
      .innerJoin(
        locations,
        and(eq(equipment.locationId, locations.locationId), eq(equipment.unitId, locations.unitId)),
      )
      .where(and(eq(equipment.unitId, unitId), eq(equipment.eqId, eqId)))
      .limit(1);
    if (!rows[0]) return null;
    return {...rows[0], status: rows[0].status as EquipmentOperationalStatus};
  }

  async createWithAudit(
    input: {
      readonly actionId: string;
      readonly alertId: string;
      readonly unitId: string;
      readonly eqId: string;
      readonly title: string;
      readonly description: string;
      readonly severity: 'high' | 'medium' | 'low';
      readonly dueIso: string;
      readonly reportedByUserId: string;
      readonly actorRole: UserRole;
      readonly assigneeName: string;
      readonly setEquipmentStatus?: 'unchanged' | 'maintenance' | 'down';
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<CorrectiveActionRecord> {
    const batchOps: BatchItem<'sqlite'>[] = [
      this.db.insert(correctiveActions).values({
        actionId: input.actionId,
        unitId: input.unitId,
        eqId: input.eqId,
        sourceInspectionId: null,
        title: input.title.trim(),
        description: input.description.trim(),
        severity: input.severity,
        status: 'open',
        dueIso: input.dueIso,
        reportedByUserId: input.reportedByUserId,
        assigneeName: input.assigneeName.trim(),
        resolutionNotes: null,
        closedByUserId: null,
        closedAt: null,
        linkedAlertId: input.alertId,
        createdAt: input.nowIso,
        updatedAt: input.nowIso,
      }),
      this.db.insert(correctiveActionHistory).values({
        historyId: `hist-${crypto.randomUUID().slice(0, 8)}`,
        actionId: input.actionId,
        actorUserId: input.reportedByUserId,
        actorRole: input.actorRole,
        actionLabel: 'פתיחת פעולה מתקנת',
        note: input.description.trim(),
        createdAt: input.nowIso,
      }),
      this.db.insert(operationalAlerts).values({
        alertId: input.alertId,
        unitId: input.unitId,
        severity: input.severity === 'high' ? 'error' : 'warning',
        title: input.title.trim(),
        detail: input.description.trim(),
        targetRoute: '/tasks',
        eqId: input.eqId,
        sourceActionId: input.actionId,
        isResolved: false,
        createdAt: input.nowIso,
      }),
    ];

    if (input.setEquipmentStatus === 'maintenance' || input.setEquipmentStatus === 'down') {
      batchOps.push(
        this.db
          .update(equipment)
          .set({status: input.setEquipmentStatus, updatedAt: input.nowIso})
          .where(and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.eqId))),
      );
    }

    batchOps.push(this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)));

    await executeBatch(this.db, batchOps);
    const created = await this.findById(input.unitId, input.actionId);
    if (!created) {
      throw new Error('Failed to load created corrective action');
    }
    return created;
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly actionId: string;
      readonly actorUserId: string;
      readonly actorRole: UserRole;
      readonly patch: {
        readonly title?: string;
        readonly description?: string;
        readonly severity?: 'high' | 'medium' | 'low';
        readonly assigneeName?: string;
        readonly dueIso?: string;
        readonly resolutionNotes?: string;
        readonly status?: Exclude<CorrectiveActionStatus, 'closed'>;
      };
      readonly historyLabel: string;
      readonly historyNote?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<CorrectiveActionRecord | null> {
    const setValues: Partial<typeof correctiveActions.$inferInsert> = {
      updatedAt: input.nowIso,
    };
    if (input.patch.title !== undefined) setValues.title = input.patch.title.trim();
    if (input.patch.description !== undefined) setValues.description = input.patch.description.trim();
    if (input.patch.severity !== undefined) setValues.severity = input.patch.severity;
    if (input.patch.assigneeName !== undefined) setValues.assigneeName = input.patch.assigneeName.trim();
    if (input.patch.dueIso !== undefined) setValues.dueIso = input.patch.dueIso;
    if (input.patch.resolutionNotes !== undefined) {
      setValues.resolutionNotes = normalizeOptionalText(input.patch.resolutionNotes);
    }
    if (input.patch.status !== undefined) setValues.status = input.patch.status;

    await this.db.batch([
      this.db
        .update(correctiveActions)
        .set(setValues)
        .where(
          and(eq(correctiveActions.unitId, input.unitId), eq(correctiveActions.actionId, input.actionId)),
        ),
      this.db.insert(correctiveActionHistory).values({
        historyId: `hist-${crypto.randomUUID().slice(0, 8)}`,
        actionId: input.actionId,
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        actionLabel: input.historyLabel,
        note: normalizeOptionalText(input.historyNote),
        createdAt: input.nowIso,
      }),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);

    return this.findById(input.unitId, input.actionId);
  }

  /**
   * Atomically closes a corrective action, records history, resolves linked operational alerts,
   * and writes audit log. NEVER modifies equipment.status.
   */
  async closeWithAudit(
    input: {
      readonly unitId: string;
      readonly actionId: string;
      readonly actorUserId: string;
      readonly actorRole: UserRole;
      readonly closureNote: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<CorrectiveActionRecord | null> {
    await this.db.batch([
      this.db
        .update(correctiveActions)
        .set({
          status: 'closed',
          closedByUserId: input.actorUserId,
          closedAt: input.nowIso,
          resolutionNotes: input.closureNote.trim(),
          updatedAt: input.nowIso,
        })
        .where(
          and(eq(correctiveActions.unitId, input.unitId), eq(correctiveActions.actionId, input.actionId)),
        ),
      this.db.insert(correctiveActionHistory).values({
        historyId: `hist-${crypto.randomUUID().slice(0, 8)}`,
        actionId: input.actionId,
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        actionLabel: 'אישור סגירת פעולה מתקנת',
        note: input.closureNote.trim(),
        createdAt: input.nowIso,
      }),
      this.db
        .update(operationalAlerts)
        .set({isResolved: true})
        .where(
          and(
            eq(operationalAlerts.unitId, input.unitId),
            eq(operationalAlerts.sourceActionId, input.actionId),
          ),
        ),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);

    return this.findById(input.unitId, input.actionId);
  }

  async listReturnToService(unitId: string): Promise<readonly ReturnToServiceRecord[]> {
    const rows = await this.db
      .select({
        rtsId: returnToServiceLogs.rtsId,
        eqId: returnToServiceLogs.eqId,
        previousStatus: returnToServiceLogs.previousStatus,
        authorizedBy: users.fullName,
        authorizedRole: returnToServiceLogs.authorizedRole,
        reason: returnToServiceLogs.reason,
        createdAt: returnToServiceLogs.createdAt,
      })
      .from(returnToServiceLogs)
      .innerJoin(users, eq(returnToServiceLogs.authorizedByUserId, users.userId))
      .where(eq(returnToServiceLogs.unitId, unitId))
      .orderBy(desc(returnToServiceLogs.createdAt));

    return rows.map((row) => ({
      rtsId: row.rtsId,
      eqId: row.eqId,
      previousStatus: row.previousStatus as EquipmentOperationalStatus,
      authorizedBy: row.authorizedBy,
      authorizedRole: row.authorizedRole as UserRole,
      rationale: row.reason,
      timestampIso: row.createdAt,
    }));
  }

  async returnToServiceAtomic(
    input: {
      readonly rtsId: string;
      readonly unitId: string;
      readonly eqId: string;
      readonly previousStatus: 'maintenance' | 'down';
      readonly authorizedByUserId: string;
      readonly authorizedByName: string;
      readonly authorizedRole: UserRole;
      readonly reason: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ReturnToServiceRecord> {
    await this.db.batch([
      this.db
        .update(equipment)
        .set({status: 'active', updatedAt: input.nowIso})
        .where(and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.eqId))),
      this.db.insert(returnToServiceLogs).values({
        rtsId: input.rtsId,
        unitId: input.unitId,
        eqId: input.eqId,
        previousStatus: input.previousStatus,
        newStatus: 'active',
        authorizedByUserId: input.authorizedByUserId,
        authorizedRole: input.authorizedRole,
        reason: input.reason.trim(),
        createdAt: input.nowIso,
      }),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);

    return {
      rtsId: input.rtsId,
      eqId: input.eqId,
      previousStatus: input.previousStatus,
      authorizedBy: input.authorizedByName,
      authorizedRole: input.authorizedRole,
      rationale: input.reason.trim(),
      timestampIso: input.nowIso,
    };
  }
}
