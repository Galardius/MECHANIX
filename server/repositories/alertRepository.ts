import {and, desc, eq} from 'drizzle-orm';
import type {OperationalAlert} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {alertReads, operationalAlerts} from '../db/schema';
import {executeBatch} from './normalize';

export class D1AlertRepository {
  constructor(private readonly db: MechanixDatabase) {}

  /**
   * Returns unresolved operational alerts for the unit with per-user unread state.
   * Reading an alert inserts into alert_reads ONLY and never changes is_resolved.
   */
  async listUnresolvedForUser(unitId: string, userId: string): Promise<readonly OperationalAlert[]> {
    const rows = await this.db
      .select({
        alertId: operationalAlerts.alertId,
        severity: operationalAlerts.severity,
        title: operationalAlerts.title,
        detail: operationalAlerts.detail,
        targetRoute: operationalAlerts.targetRoute,
        eqId: operationalAlerts.eqId,
        createdAt: operationalAlerts.createdAt,
        readAt: alertReads.readAt,
      })
      .from(operationalAlerts)
      .leftJoin(
        alertReads,
        and(eq(alertReads.alertId, operationalAlerts.alertId), eq(alertReads.userId, userId)),
      )
      .where(and(eq(operationalAlerts.unitId, unitId), eq(operationalAlerts.isResolved, false)))
      .orderBy(desc(operationalAlerts.createdAt));

    return rows.map((row) => ({
      alertId: row.alertId,
      severity: row.severity as 'error' | 'warning' | 'info',
      title: row.title,
      detail: row.detail,
      targetRoute: row.targetRoute,
      eqId: row.eqId ?? undefined,
      createdIso: row.createdAt,
      unread: row.readAt === null,
    }));
  }

  async existsInUnit(unitId: string, alertId: string): Promise<boolean> {
    const rows = await this.db
      .select({alertId: operationalAlerts.alertId})
      .from(operationalAlerts)
      .where(and(eq(operationalAlerts.unitId, unitId), eq(operationalAlerts.alertId, alertId)))
      .limit(1);
    return rows.length > 0;
  }

  async markRead(alertId: string, userId: string, nowIso: string): Promise<void> {
    await this.db
      .insert(alertReads)
      .values({alertId, userId, readAt: nowIso})
      .onConflictDoNothing({target: [alertReads.alertId, alertReads.userId]});
  }

  async markAllReadInUnit(unitId: string, userId: string, nowIso: string): Promise<void> {
    const rows = await this.db
      .select({alertId: operationalAlerts.alertId})
      .from(operationalAlerts)
      .where(and(eq(operationalAlerts.unitId, unitId), eq(operationalAlerts.isResolved, false)));

    if (rows.length === 0) return;

    const batchOps = rows.map((row) =>
      this.db
        .insert(alertReads)
        .values({alertId: row.alertId, userId, readAt: nowIso})
        .onConflictDoNothing({target: [alertReads.alertId, alertReads.userId]}),
    );
    await executeBatch(this.db, batchOps);
  }
}
