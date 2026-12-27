import {getNow} from '../../shared/domain/clock';
import type {MechanixDatabase} from '../db/client';
import {auditLogs} from '../db/schema';
import type {AuditLogInput, AuditRepository} from './types';

const REDACTED_KEYS = /(?:password|secret|token|cookie|authorization|csrf)/i;

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      clean[key] = REDACTED_KEYS.test(key) ? '[REDACTED]' : redactValue(nested);
    }
    return clean;
  }
  return value;
}

function sanitizeMetadata(meta: Record<string, unknown> | undefined): string | null {
  if (!meta) return null;
  return JSON.stringify(redactValue(meta));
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
