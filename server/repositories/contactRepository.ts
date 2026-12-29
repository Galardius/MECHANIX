import {and, asc, eq, or, type SQL} from 'drizzle-orm';
import type {ContactKind, ContactPreview} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, contacts} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {normalizeOptionalText} from './normalize';
import {likeContains} from './search';
import type {AuditLogInput} from './types';

function parseStringArray(raw: string | null): readonly string[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : undefined;
  } catch {
    return undefined;
  }
}

function serializeStringArray(values?: readonly string[]): string | null {
  if (!values || values.length === 0) return null;
  const cleaned = values.map((v) => v.trim()).filter(Boolean);
  return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}

function mapContact(row: typeof contacts.$inferSelect): ContactPreview {
  const kind: ContactKind =
    row.kind === 'department' || row.kind === 'service_provider' ? row.kind : 'vendor';
  return {
    contactId: row.contactId,
    name: row.name,
    roleTitle: row.roleTitle,
    departmentOrVendor: row.departmentOrVendor,
    kind,
    phone: row.phone,
    email: row.email ?? undefined,
    linkedEquipmentIds: parseStringArray(row.linkedEquipmentIdsJson),
    serviceAgreementStartIso: row.serviceAgreementStartIso ?? undefined,
    serviceAgreementEndIso: row.serviceAgreementEndIso ?? undefined,
    notes: row.notes ?? undefined,
    isArchived: row.isArchived,
    archivedAtIso: row.isArchived ? row.updatedAt : undefined,
    updatedAtIso: row.updatedAt,
  };
}

export class D1ContactRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(
    unitId: string,
    includeArchived = false,
    q?: string,
  ): Promise<readonly ContactPreview[]> {
    const conditions: SQL[] = [eq(contacts.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(contacts.isArchived, false));
    }
    const trimmed = q?.trim();
    if (trimmed) {
      const expr = or(
        likeContains(contacts.name, trimmed),
        likeContains(contacts.roleTitle, trimmed),
        likeContains(contacts.departmentOrVendor, trimmed),
        likeContains(contacts.phone, trimmed),
        likeContains(contacts.notes, trimmed),
        likeContains(contacts.linkedEquipmentIdsJson, trimmed),
      );
      if (expr) conditions.push(expr);
    }
    const rows = await this.db
      .select()
      .from(contacts)
      .where(and(...conditions))
      .orderBy(asc(contacts.departmentOrVendor), asc(contacts.name));
    return rows.map(mapContact);
  }

  async findById(unitId: string, contactId: string): Promise<ContactPreview | null> {
    const rows = await this.db
      .select()
      .from(contacts)
      .where(and(eq(contacts.unitId, unitId), eq(contacts.contactId, contactId)))
      .limit(1);
    return rows[0] ? mapContact(rows[0]) : null;
  }

  async createWithAudit(
    input: {
      readonly contactId: string;
      readonly unitId: string;
      readonly name: string;
      readonly roleTitle: string;
      readonly departmentOrVendor: string;
      readonly kind: ContactKind;
      readonly phone: string;
      readonly email?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly serviceAgreementStartIso?: string;
      readonly serviceAgreementEndIso?: string;
      readonly notes?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ContactPreview> {
    const values: typeof contacts.$inferInsert = {
      contactId: input.contactId,
      unitId: input.unitId,
      name: input.name.trim(),
      roleTitle: input.roleTitle.trim(),
      departmentOrVendor: input.departmentOrVendor.trim(),
      kind: input.kind,
      phone: input.phone.trim(),
      email: normalizeOptionalText(input.email),
      linkedEquipmentIdsJson: serializeStringArray(input.linkedEquipmentIds),
      serviceAgreementStartIso: normalizeOptionalText(input.serviceAgreementStartIso),
      serviceAgreementEndIso: normalizeOptionalText(input.serviceAgreementEndIso),
      notes: normalizeOptionalText(input.notes),
      isArchived: false,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    };
    const [inserted] = await this.db.batch([
      this.db.insert(contacts).values(values).returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return mapContact(inserted[0]);
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly contactId: string;
      readonly name: string;
      readonly roleTitle: string;
      readonly departmentOrVendor: string;
      readonly kind: ContactKind;
      readonly phone: string;
      readonly email?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly serviceAgreementStartIso?: string;
      readonly serviceAgreementEndIso?: string;
      readonly notes?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ContactPreview | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(contacts)
        .set({
          name: input.name.trim(),
          roleTitle: input.roleTitle.trim(),
          departmentOrVendor: input.departmentOrVendor.trim(),
          kind: input.kind,
          phone: input.phone.trim(),
          email: normalizeOptionalText(input.email),
          linkedEquipmentIdsJson: serializeStringArray(input.linkedEquipmentIds),
          serviceAgreementStartIso: normalizeOptionalText(input.serviceAgreementStartIso),
          serviceAgreementEndIso: normalizeOptionalText(input.serviceAgreementEndIso),
          notes: normalizeOptionalText(input.notes),
          updatedAt: input.nowIso,
        })
        .where(and(eq(contacts.unitId, input.unitId), eq(contacts.contactId, input.contactId)))
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapContact(updated[0]) : null;
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly contactId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ContactPreview | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(contacts)
        .set({isArchived: input.isArchived, updatedAt: input.nowIso})
        .where(and(eq(contacts.unitId, input.unitId), eq(contacts.contactId, input.contactId)))
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapContact(updated[0]) : null;
  }
}
