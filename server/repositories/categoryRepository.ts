import {and, asc, eq} from 'drizzle-orm';
import type {ManagedCategoryRecord} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, equipmentCategories} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {normalizeOptionalText} from './normalize';
import type {AuditLogInput} from './types';

function mapCategory(row: typeof equipmentCategories.$inferSelect): ManagedCategoryRecord {
  return {
    categoryId: row.categoryId,
    name: row.name,
    defaultFamily: row.description ?? undefined,
    isArchived: !row.isActive,
    createdAtIso: row.createdAt,
    updatedAtIso: row.updatedAt,
  };
}

export class D1CategoryRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(unitId: string, includeArchived = true): Promise<readonly ManagedCategoryRecord[]> {
    const conditions = [eq(equipmentCategories.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(equipmentCategories.isActive, true));
    }
    const rows = await this.db
      .select()
      .from(equipmentCategories)
      .where(and(...conditions))
      .orderBy(asc(equipmentCategories.name));
    return rows.map(mapCategory);
  }

  async findById(unitId: string, categoryId: string): Promise<ManagedCategoryRecord | null> {
    const rows = await this.db
      .select()
      .from(equipmentCategories)
      .where(and(eq(equipmentCategories.unitId, unitId), eq(equipmentCategories.categoryId, categoryId)))
      .limit(1);
    return rows[0] ? mapCategory(rows[0]) : null;
  }

  async findByName(unitId: string, name: string): Promise<ManagedCategoryRecord | null> {
    const rows = await this.db
      .select()
      .from(equipmentCategories)
      .where(and(eq(equipmentCategories.unitId, unitId), eq(equipmentCategories.name, name.trim())))
      .limit(1);
    return rows[0] ? mapCategory(rows[0]) : null;
  }

  async createWithAudit(
    input: {
      readonly categoryId: string;
      readonly unitId: string;
      readonly name: string;
      readonly defaultFamily?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ManagedCategoryRecord> {
    const values = {
      categoryId: input.categoryId,
      unitId: input.unitId,
      name: input.name.trim(),
      description: normalizeOptionalText(input.defaultFamily),
      isActive: true,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    };
    await this.db.batch([
      this.db.insert(equipmentCategories).values(values),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return {
      categoryId: values.categoryId,
      name: values.name,
      defaultFamily: values.description ?? undefined,
      isArchived: false,
      createdAtIso: values.createdAt,
      updatedAtIso: values.updatedAt,
    };
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly categoryId: string;
      readonly name: string;
      readonly defaultFamily?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ManagedCategoryRecord | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(equipmentCategories)
        .set({
          name: input.name.trim(),
          description: normalizeOptionalText(input.defaultFamily),
          updatedAt: input.nowIso,
        })
        .where(
          and(
            eq(equipmentCategories.unitId, input.unitId),
            eq(equipmentCategories.categoryId, input.categoryId),
          ),
        )
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapCategory(updated[0]) : null;
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly categoryId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<ManagedCategoryRecord | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(equipmentCategories)
        .set({isActive: !input.isArchived, updatedAt: input.nowIso})
        .where(
          and(
            eq(equipmentCategories.unitId, input.unitId),
            eq(equipmentCategories.categoryId, input.categoryId),
          ),
        )
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ? mapCategory(updated[0]) : null;
  }
}
