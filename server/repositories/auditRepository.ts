import {getNow} from '../../shared/domain/clock';
import type {MechanixDatabase} from '../db/client';
import {auditLogs} from '../db/schema';
import type {AuditLogInput, AuditRepository} from './types';

const REDACTED_KEYS = /(?:password|secret|token|cookie|authorization|csrf)/i;

function sanitizeMetadata(meta: Record<string, unknown> | undefined): string | null {
  if (!meta) return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    clean[key] = REDACTED_KEYS.test(key) ? '[REDACTED]' : value;
  }
  return JSON.stringify(clean);
}

export class D1AuditRepository implements AuditRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async append(entry: AuditLogInput): Promise<void> {
    await this.db.insert(auditLogs).values({
      auditId: crypto.randomUUID(),
      actorUserId: entry.actorUserId,
      actorUnitId: entry.actorUnitId,
      requestId: entry.requestId,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      outcome: entry.outcome,
      metadataJson: sanitizeMetadata(entry.metadata),
      createdAt: getNow().toISOString(),
    });
  }
}
