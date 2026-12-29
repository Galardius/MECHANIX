import {and, asc, eq, or, type SQL} from 'drizzle-orm';
import type {KnowledgeEntry} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, knowledgeEntries} from '../db/schema';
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

function mapKnowledge(row: typeof knowledgeEntries.$inferSelect): KnowledgeEntry {
  return {
    docId: row.docId,
    code: row.code,
    kind: row.kind === 'guide' ? 'guide' : 'fault',
    title: row.title,
    errorCode: row.errorCode ?? undefined,
    equipmentFamily: row.equipmentFamily ?? undefined,
    relatedModel: row.relatedModel ?? undefined,
    linkedEquipmentIds: parseStringArray(row.linkedEquipmentIdsJson),
    summary: row.summary,
    symptoms: parseStringArray(row.symptomsJson),
    possibleCauses: parseStringArray(row.possibleCausesJson),
    diagnosticSteps: parseStringArray(row.diagnosticStepsJson),
    resolutionInstructions: parseStringArray(row.resolutionInstructionsJson),
    parts: row.parts ?? undefined,
    documentReferences: parseStringArray(row.documentReferencesJson),
    updatedIso: row.updatedAt.slice(0, 10),
    isArchived: row.isArchived,
    archivedAtIso: row.isArchived ? row.updatedAt : undefined,
  };
}

export class D1KnowledgeRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(
    unitId: string,
    includeArchived = false,
    q?: string,
  ): Promise<readonly KnowledgeEntry[]> {
    const conditions: SQL[] = [eq(knowledgeEntries.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(knowledgeEntries.isArchived, false));
    }
    const trimmed = q?.trim();
    if (trimmed) {
      const expr = or(
        likeContains(knowledgeEntries.code, trimmed),
        likeContains(knowledgeEntries.title, trimmed),
        likeContains(knowledgeEntries.errorCode, trimmed),
        likeContains(knowledgeEntries.equipmentFamily, trimmed),
        likeContains(knowledgeEntries.relatedModel, trimmed),
        likeContains(knowledgeEntries.summary, trimmed),
        likeContains(knowledgeEntries.symptomsJson, trimmed),
        likeContains(knowledgeEntries.resolutionInstructionsJson, trimmed),
        likeContains(knowledgeEntries.parts, trimmed),
        likeContains(knowledgeEntries.linkedEquipmentIdsJson, trimmed),
      );
      if (expr) conditions.push(expr);
    }
    const rows = await this.db
      .select()
      .from(knowledgeEntries)
      .where(and(...conditions))
      .orderBy(asc(knowledgeEntries.code));
    return rows.map(mapKnowledge);
  }

  async findById(unitId: string, docId: string): Promise<KnowledgeEntry | null> {
    const rows = await this.db
      .select()
      .from(knowledgeEntries)
      .where(and(eq(knowledgeEntries.unitId, unitId), eq(knowledgeEntries.docId, docId)))
      .limit(1);
    return rows[0] ? mapKnowledge(rows[0]) : null;
  }

  async createWithAudit(
    input: {
      readonly docId: string;
      readonly unitId: string;
      readonly code: string;
      readonly kind: 'fault' | 'guide';
      readonly title: string;
      readonly errorCode?: string;
      readonly equipmentFamily?: string;
      readonly relatedModel?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly summary: string;
      readonly symptoms?: readonly string[];
      readonly possibleCauses?: readonly string[];
      readonly diagnosticSteps?: readonly string[];
      readonly resolutionInstructions?: readonly string[];
      readonly parts?: string;
      readonly documentReferences?: readonly string[];
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<KnowledgeEntry> {
    const values: typeof knowledgeEntries.$inferInsert = {
      docId: input.docId,
      unitId: input.unitId,
      code: input.code.trim(),
      kind: input.kind,
      title: input.title.trim(),
      errorCode: normalizeOptionalText(input.errorCode),
      equipmentFamily: normalizeOptionalText(input.equipmentFamily),
      relatedModel: normalizeOptionalText(input.relatedModel),
      linkedEquipmentIdsJson: serializeStringArray(input.linkedEquipmentIds),
      summary: input.summary.trim(),
      symptomsJson: serializeStringArray(input.symptoms),
      possibleCausesJson: serializeStringArray(input.possibleCauses),
      diagnosticStepsJson: serializeStringArray(input.diagnosticSteps),
      resolutionInstructionsJson: serializeStringArray(input.resolutionInstructions),
      parts: normalizeOptionalText(input.parts),
      documentReferencesJson: serializeStringArray(input.documentReferences),
      isArchived: false,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    };
    const [inserted] = await this.db.batch([
      this.db.insert(knowledgeEntries).values(values).returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return mapKnowledge(inserted[0]);
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly docId: string;
      readonly kind: 'fault' | 'guide';
      readonly title: string;
      readonly errorCode?: string;
      readonly equipmentFamily?: string;
      readonly relatedModel?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly summary: string;
      readonly symptoms?: readonly string[];
      readonly possibleCauses?: readonly string[];
      readonly diagnosticSteps?: readonly string[];
      readonly resolutionInstructions?: readonly string[];
      readonly parts?: string;
      readonly documentReferences?: readonly string[];
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<KnowledgeEntry | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(knowledgeEntries)
        .set({
          kind: input.kind,
          title: input.title.trim(),
          errorCode: normalizeOptionalText(input.errorCode),
          equipmentFamily: normalizeOptionalText(input.equipmentFamily),
          relatedModel: normalizeOptionalText(input.relatedModel),
          linkedEquipmentIdsJson: serializeStringArray(input.linkedEquipmentIds),
          summary: input.summary.trim(),
          symptomsJson: serializeStringArray(input.symptoms),
          possibleCausesJson: serializeStringArray(input.possibleCauses),
          diagnosticStepsJson: serializeStringArray(input.diagnosticSteps),
          resolutionInstructionsJson: serializeStringArray(input.resolutionInstructions),
          parts: normalizeOptionalText(input.parts),
          documentReferencesJson: serializeStringArray(input.documentReferences),
          updatedAt: input.nowIso,
        })
        .where(
          and(eq(knowledgeEntries.unitId, input.unitId), eq(knowledgeEntries.docId, input.docId)),
        )
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapKnowledge(updated[0]) : null;
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly docId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<KnowledgeEntry | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(knowledgeEntries)
        .set({isArchived: input.isArchived, updatedAt: input.nowIso})
        .where(
          and(eq(knowledgeEntries.unitId, input.unitId), eq(knowledgeEntries.docId, input.docId)),
        )
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapKnowledge(updated[0]) : null;
  }
}
