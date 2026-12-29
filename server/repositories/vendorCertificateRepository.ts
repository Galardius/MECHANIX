import {and, asc, eq} from 'drizzle-orm';
import {clampCertificateAlertDays, DEFAULT_CERTIFICATE_ALERT_DAYS} from '../../shared/domain/vendorCertificates';
import type {
  CertificateVerificationStatus,
  UserRole,
  VendorCertificateRecord,
} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, contacts, unitCertificateSettings, users, vendorCertificates} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {normalizeOptionalText} from './normalize';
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

function mapCertificateRow(row: {
  certId: string;
  vendorName: string;
  contactId: string | null;
  linkedEquipmentIdsJson: string | null;
  certificateType: string;
  certificateNumber: string;
  issuedIso: string;
  expiresIso: string;
  verificationStatus: string;
  verifiedByName: string | null;
  verifiedRole: string | null;
  verifiedAt: string | null;
  notes: string | null;
  isArchived: boolean;
  updatedAt: string;
}): VendorCertificateRecord {
  const status: CertificateVerificationStatus =
    row.verificationStatus === 'verified' ? 'verified' : 'pending_verification';
  return {
    certId: row.certId,
    vendorName: row.vendorName,
    contactId: row.contactId ?? undefined,
    linkedEquipmentIds: parseStringArray(row.linkedEquipmentIdsJson),
    certificateType: row.certificateType,
    certificateNumber: row.certificateNumber,
    issuedIso: row.issuedIso,
    expiresIso: row.expiresIso,
    verificationStatus: status,
    verifiedBy: row.verifiedByName ?? undefined,
    verifiedRole: row.verifiedRole ? (row.verifiedRole as UserRole) : undefined,
    verifiedAtIso: row.verifiedAt ?? undefined,
    notes: row.notes ?? undefined,
    isArchived: row.isArchived,
    archivedAtIso: row.isArchived ? row.updatedAt : undefined,
  };
}

export class D1VendorCertificateRepository {
  constructor(private readonly db: MechanixDatabase) {}

  private baseSelect() {
    return this.db
      .select({
        certId: vendorCertificates.certId,
        vendorName: vendorCertificates.vendorName,
        contactId: vendorCertificates.contactId,
        linkedEquipmentIdsJson: vendorCertificates.linkedEquipmentIdsJson,
        certificateType: vendorCertificates.certificateType,
        certificateNumber: vendorCertificates.certificateNumber,
        issuedIso: vendorCertificates.issuedIso,
        expiresIso: vendorCertificates.expiresIso,
        verificationStatus: vendorCertificates.verificationStatus,
        verifiedByName: users.fullName,
        verifiedRole: vendorCertificates.verifiedRole,
        verifiedAt: vendorCertificates.verifiedAt,
        notes: vendorCertificates.notes,
        isArchived: vendorCertificates.isArchived,
        updatedAt: vendorCertificates.updatedAt,
      })
      .from(vendorCertificates)
      .leftJoin(users, eq(vendorCertificates.verifiedByUserId, users.userId));
  }

  async getAlertWindowDays(unitId: string): Promise<number> {
    const rows = await this.db
      .select({alertWindowDays: unitCertificateSettings.alertWindowDays})
      .from(unitCertificateSettings)
      .where(eq(unitCertificateSettings.unitId, unitId))
      .limit(1);
    return rows[0] ? clampCertificateAlertDays(rows[0].alertWindowDays) : DEFAULT_CERTIFICATE_ALERT_DAYS;
  }

  async setAlertWindowDaysWithAudit(
    unitId: string,
    days: number,
    nowIso: string,
    audit: AuditLogInput,
  ): Promise<number> {
    const clamped = clampCertificateAlertDays(days);
    await this.db.batch([
      this.db
        .insert(unitCertificateSettings)
        .values({unitId, alertWindowDays: clamped, updatedAt: nowIso})
        .onConflictDoUpdate({
          target: unitCertificateSettings.unitId,
          set: {alertWindowDays: clamped, updatedAt: nowIso},
        }),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return clamped;
  }

  async list(unitId: string, includeArchived = false): Promise<{
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  }> {
    const conditions = [eq(vendorCertificates.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(vendorCertificates.isArchived, false));
    }
    const [alertWindowDays, rows] = await Promise.all([
      this.getAlertWindowDays(unitId),
      this.baseSelect()
        .where(and(...conditions))
        .orderBy(asc(vendorCertificates.expiresIso), asc(vendorCertificates.vendorName)),
    ]);
    return {alertWindowDays, items: rows.map(mapCertificateRow)};
  }

  async findById(unitId: string, certId: string): Promise<VendorCertificateRecord | null> {
    const rows = await this.baseSelect()
      .where(and(eq(vendorCertificates.unitId, unitId), eq(vendorCertificates.certId, certId)))
      .limit(1);
    return rows[0] ? mapCertificateRow(rows[0]) : null;
  }

  async contactExistsInUnit(unitId: string, contactId: string): Promise<boolean> {
    const rows = await this.db
      .select({contactId: contacts.contactId})
      .from(contacts)
      .where(and(eq(contacts.unitId, unitId), eq(contacts.contactId, contactId)))
      .limit(1);
    return rows.length > 0;
  }

  async createWithAudit(
    input: {
      readonly certId: string;
      readonly unitId: string;
      readonly vendorName: string;
      readonly contactId?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly certificateType: string;
      readonly certificateNumber: string;
      readonly issuedIso: string;
      readonly expiresIso: string;
      readonly notes?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<VendorCertificateRecord> {
    await this.db.batch([
      this.db.insert(vendorCertificates).values({
        certId: input.certId,
        unitId: input.unitId,
        vendorName: input.vendorName.trim(),
        contactId: normalizeOptionalText(input.contactId),
        linkedEquipmentIdsJson: serializeStringArray(input.linkedEquipmentIds),
        certificateType: input.certificateType.trim(),
        certificateNumber: input.certificateNumber.trim(),
        issuedIso: input.issuedIso,
        expiresIso: input.expiresIso,
        // AGENTS.md Rule 8: never mark a new certificate as verified automatically
        verificationStatus: 'pending_verification',
        verifiedByUserId: null,
        verifiedRole: null,
        verifiedAt: null,
        notes: normalizeOptionalText(input.notes),
        isArchived: false,
        createdAt: input.nowIso,
        updatedAt: input.nowIso,
      }),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    const created = await this.findById(input.unitId, input.certId);
    if (!created) {
      throw new Error('Failed to load created vendor certificate');
    }
    return created;
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly certId: string;
      readonly vendorName: string;
      readonly contactId?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly certificateType: string;
      readonly certificateNumber: string;
      readonly issuedIso: string;
      readonly expiresIso: string;
      readonly notes?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<VendorCertificateRecord | null> {
    await this.db.batch([
      this.db
        .update(vendorCertificates)
        .set({
          vendorName: input.vendorName.trim(),
          contactId: normalizeOptionalText(input.contactId),
          linkedEquipmentIdsJson: serializeStringArray(input.linkedEquipmentIds),
          certificateType: input.certificateType.trim(),
          certificateNumber: input.certificateNumber.trim(),
          issuedIso: input.issuedIso,
          expiresIso: input.expiresIso,
          notes: normalizeOptionalText(input.notes),
          updatedAt: input.nowIso,
        })
        .where(and(eq(vendorCertificates.unitId, input.unitId), eq(vendorCertificates.certId, input.certId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findById(input.unitId, input.certId);
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly certId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<VendorCertificateRecord | null> {
    await this.db.batch([
      this.db
        .update(vendorCertificates)
        .set({isArchived: input.isArchived, updatedAt: input.nowIso})
        .where(and(eq(vendorCertificates.unitId, input.unitId), eq(vendorCertificates.certId, input.certId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findById(input.unitId, input.certId);
  }

  async verifyWithAudit(
    input: {
      readonly unitId: string;
      readonly certId: string;
      readonly verifiedByUserId: string;
      readonly verifiedRole: UserRole;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<VendorCertificateRecord | null> {
    await this.db.batch([
      this.db
        .update(vendorCertificates)
        .set({
          verificationStatus: 'verified',
          verifiedByUserId: input.verifiedByUserId,
          verifiedRole: input.verifiedRole,
          verifiedAt: input.nowIso,
          updatedAt: input.nowIso,
        })
        .where(and(eq(vendorCertificates.unitId, input.unitId), eq(vendorCertificates.certId, input.certId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findById(input.unitId, input.certId);
  }
}
