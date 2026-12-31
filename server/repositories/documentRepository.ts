import {and, asc, desc, eq, inArray, ne, or, type SQL} from 'drizzle-orm';
import type {DocumentCategory, TechnicalDocumentRecord} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, contacts, equipment, technicalDocuments} from '../db/schema';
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

function mapDocument(row: typeof technicalDocuments.$inferSelect): TechnicalDocumentRecord {
  return {
    docId: row.docId,
    title: row.title,
    category: row.category as DocumentCategory,
    referenceCode: row.referenceCode ?? undefined,
    version: row.version,
    documentDateIso: row.documentDateIso,
    description: row.description ?? undefined,
    linkedEquipmentIds: parseStringArray(row.linkedEquipmentIdsJson),
    linkedContactId: row.linkedContactId ?? undefined,
    supplierName: row.supplierName ?? undefined,
    externalUrl: row.externalUrl ?? undefined,
    storageProvider:
      row.storageProvider === 'r2' || row.storageProvider === 'r2_pending'
        ? row.storageProvider
        : 'none',
    storageObjectKey: row.storageObjectKey ?? undefined,
    fileName: row.fileName ?? undefined,
    mimeType: row.mimeType ?? undefined,
    fileSizeBytes: row.fileSizeBytes ?? undefined,
    isArchived: row.isArchived,
    archivedAtIso: row.archivedAt ?? undefined,
    createdAtIso: row.createdAt,
    updatedAtIso: row.updatedAt,
  };
}

export interface TechnicalDocumentWriteInput {
  readonly title: string;
  readonly category: DocumentCategory;
  readonly referenceCode?: string;
  readonly version: string;
  readonly documentDateIso: string;
  readonly description?: string;
  readonly linkedEquipmentIds?: readonly string[];
  readonly linkedContactId?: string;
  readonly supplierName?: string;
  readonly externalUrl?: string;
  readonly storageProvider: 'none' | 'r2_pending' | 'r2';
  readonly storageObjectKey?: string;
  readonly fileName?: string;
}

export class D1TechnicalDocumentRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(
    unitId: string,
    includeArchived = false,
    q?: string,
  ): Promise<readonly TechnicalDocumentRecord[]> {
    const conditions: SQL[] = [eq(technicalDocuments.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(technicalDocuments.isArchived, false));
    }
    const trimmed = q?.trim();
    if (trimmed) {
      const expr = or(
        likeContains(technicalDocuments.title, trimmed),
        likeContains(technicalDocuments.referenceCode, trimmed),
        likeContains(technicalDocuments.description, trimmed),
        likeContains(technicalDocuments.supplierName, trimmed),
        likeContains(technicalDocuments.fileName, trimmed),
      );
      if (expr) conditions.push(expr);
    }
    const rows = await this.db
      .select()
      .from(technicalDocuments)
      .where(and(...conditions))
      .orderBy(desc(technicalDocuments.createdAt), asc(technicalDocuments.title));
    return rows.map(mapDocument);
  }

  async findById(unitId: string, docId: string): Promise<TechnicalDocumentRecord | null> {
    const rows = await this.db
      .select()
      .from(technicalDocuments)
      .where(and(eq(technicalDocuments.unitId, unitId), eq(technicalDocuments.docId, docId)))
      .limit(1);
    return rows[0] ? mapDocument(rows[0]) : null;
  }

  async findContactInUnit(
    unitId: string,
    contactId: string,
  ): Promise<{readonly contactId: string; readonly departmentOrVendor: string} | null> {
    const rows = await this.db
      .select({
        contactId: contacts.contactId,
        departmentOrVendor: contacts.departmentOrVendor,
      })
      .from(contacts)
      .where(and(eq(contacts.unitId, unitId), eq(contacts.contactId, contactId)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Returns the first linked equipment id that is missing or inactive in the unit, if any. */
  async findMissingEquipmentId(
    unitId: string,
    equipmentIds: readonly string[],
  ): Promise<string | null> {
    if (equipmentIds.length === 0) return null;
    const rows = await this.db
      .select({eqId: equipment.eqId})
      .from(equipment)
      .where(
        and(
          eq(equipment.unitId, unitId),
          inArray(equipment.eqId, [...equipmentIds]),
          eq(equipment.isActive, true),
          ne(equipment.status, 'archived'),
        ),
      );
    const found = new Set(rows.map((r) => r.eqId));
    return equipmentIds.find((id) => !found.has(id)) ?? null;
  }

  async createWithAudit(
    input: {
      readonly docId: string;
      readonly unitId: string;
      readonly document: TechnicalDocumentWriteInput;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<TechnicalDocumentRecord> {
    const doc = input.document;
    const values: typeof technicalDocuments.$inferInsert = {
      docId: input.docId,
      unitId: input.unitId,
      title: doc.title.trim(),
      category: doc.category,
      referenceCode: normalizeOptionalText(doc.referenceCode),
      version: doc.version.trim(),
      documentDateIso: doc.documentDateIso,
      description: normalizeOptionalText(doc.description),
      linkedEquipmentIdsJson: serializeStringArray(doc.linkedEquipmentIds),
      linkedContactId: normalizeOptionalText(doc.linkedContactId),
      supplierName: normalizeOptionalText(doc.supplierName),
      externalUrl: normalizeOptionalText(doc.externalUrl),
      storageProvider: doc.storageProvider,
      storageObjectKey: normalizeOptionalText(doc.storageObjectKey),
      fileName: normalizeOptionalText(doc.fileName),
      isArchived: false,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    };
    const [inserted] = await this.db.batch([
      this.db.insert(technicalDocuments).values(values).returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return mapDocument(inserted[0]);
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly docId: string;
      readonly document: TechnicalDocumentWriteInput;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<TechnicalDocumentRecord | null> {
    const doc = input.document;
    const [updated] = await this.db.batch([
      this.db
        .update(technicalDocuments)
        .set({
          title: doc.title.trim(),
          category: doc.category,
          referenceCode: normalizeOptionalText(doc.referenceCode),
          version: doc.version.trim(),
          documentDateIso: doc.documentDateIso,
          description: normalizeOptionalText(doc.description),
          linkedEquipmentIdsJson: serializeStringArray(doc.linkedEquipmentIds),
          linkedContactId: normalizeOptionalText(doc.linkedContactId),
          supplierName: normalizeOptionalText(doc.supplierName),
          externalUrl: normalizeOptionalText(doc.externalUrl),
          storageProvider: doc.storageProvider,
          storageObjectKey: normalizeOptionalText(doc.storageObjectKey),
          fileName: normalizeOptionalText(doc.fileName),
          updatedAt: input.nowIso,
        })
        .where(
          and(eq(technicalDocuments.unitId, input.unitId), eq(technicalDocuments.docId, input.docId)),
        )
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapDocument(updated[0]) : null;
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly docId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<TechnicalDocumentRecord | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(technicalDocuments)
        .set({
          isArchived: input.isArchived,
          archivedAt: input.isArchived ? input.nowIso : null,
          updatedAt: input.nowIso,
        })
        .where(
          and(eq(technicalDocuments.unitId, input.unitId), eq(technicalDocuments.docId, input.docId)),
        )
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapDocument(updated[0]) : null;
  }
}
