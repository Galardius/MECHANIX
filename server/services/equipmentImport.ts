import {eq} from 'drizzle-orm';
import type {BatchItem} from 'drizzle-orm/batch';
import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import {equipmentFormSchema} from '../../shared/schemas/equipment';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, equipment, equipmentCategories, locations} from '../db/schema';
import {ApiError} from '../errors';
import {buildAuditLogInsertValues} from '../repositories/auditRepository';
import {executeBatch, isUniqueConstraintError, normalizeOptionalText as optional} from '../repositories/normalize';

type Identifiers = Pick<typeof equipment.$inferSelect, 'eqId' | 'serialNumber' | 'assetNumber' | 'qrCode'>;
type Place = Pick<typeof locations.$inferInsert, 'building' | 'floor' | 'department' | 'room'>;
const norm = (s?: string | null) => s?.trim().toLowerCase() ?? '';
const placeKey = (p: Place) => JSON.stringify([p.building, p.floor, p.department, p.room].map(norm));

export function validateEquipmentBatch(raw: unknown, existing: readonly Identifiers[]) {
  const parsed = equipmentFormSchema.array().min(1).max(50).safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const row = issue?.path[0];
    const msg = typeof row === 'number' ? 'רשומה ' + (row + 1) + ' — ' + issue?.message : 'יש לשלוח בין 1 ל־50 רשומות.';
    throw new ApiError(400, 'VALIDATION_ERROR', msg);
  }
  const keys = ['eqId', 'serialNumber', 'assetNumber', 'qrCode'] as const;
  const seen = new Set<string>();
  for (const item of existing) {
    for (const key of keys) if (norm(item[key])) seen.add(key + ':' + norm(item[key]));
  }
  for (const item of parsed.data) {
    if (item.status === 'archived' || !item.isUnscheduled ||
        (item.recordKind === 'group' && item.quantity < 2)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מצב או כמות לא תקינים עבור ' + item.eqId);
    }
    for (const key of keys) {
      if (!norm(item[key])) continue;
      const id = key + ':' + norm(item[key]);
      if (seen.has(id)) throw new ApiError(409, 'CONFLICT', 'מזהה כפול ברשומה ' + item.eqId + ' (' + key + ')');
      seen.add(id);
    }
  }
  return parsed.data;
}

function resolveReference<T extends {isActive: boolean}>(refs: readonly T[], create: () => T): T {
  if (refs.length === 0) return create();
  const ref = refs[0];
  if (refs.length !== 1 || !ref?.isActive) {
    throw new ApiError(409, 'CONFLICT', 'נמצא מיקום או קטגוריה כפולים או בארכיון. בדקו את נתוני הבסיס.');
  }
  return ref;
}

// Keep each statement below D1's bound-parameter limit, while committing one batch.
function chunks<T>(rows: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < rows.length; i += size) groups.push(rows.slice(i, i + size));
  return groups;
}

export async function importEquipment(db: MechanixDatabase, actor: AuthenticatedPrincipal, requestId: string, raw: unknown) {
  const {unitId} = actor;
  const existing = await db.select({
    eqId: equipment.eqId, serialNumber: equipment.serialNumber,
    assetNumber: equipment.assetNumber, qrCode: equipment.qrCode,
  }).from(equipment).where(eq(equipment.unitId, unitId));
  const rows = validateEquipmentBatch(raw, existing);
  const categories = await db.select().from(equipmentCategories).where(eq(equipmentCategories.unitId, unitId));
  const places = await db.select().from(locations).where(eq(locations.unitId, unitId));
  const addedCategories: typeof categories = [];
  const addedPlaces: typeof places = [];
  const now = getNow().toISOString();
  const base = {unitId, isActive: true, createdAt: now, updatedAt: now};
  const records = rows.map((row): typeof equipment.$inferInsert => {
    const cat = resolveReference(categories.filter(c => norm(c.name) === norm(row.category)), () => {
      const item = {...base, categoryId: 'cat-' + crypto.randomUUID(), name: row.category, description: row.family};
      categories.push(item);
      addedCategories.push(item);
      return item;
    });
    const place = resolveReference(places.filter(p => placeKey(p) === placeKey(row)), () => {
      const item = {...base, locationId: 'loc-' + crypto.randomUUID(), building: row.building,
        department: row.department, floor: optional(row.floor), room: optional(row.room)};
      places.push(item);
      addedPlaces.push(item);
      return item;
    });
    return {...base, eqId: row.eqId, name: row.name, family: row.family, categoryId: cat.categoryId,
      locationId: place.locationId, recordKind: row.recordKind, quantity: row.quantity, status: row.status,
      serialNumber: optional(row.serialNumber), assetNumber: optional(row.assetNumber), qrCode: optional(row.qrCode),
      manufacturer: optional(row.manufacturer), model: optional(row.model), isUnscheduled: true,
      unscheduledReason: optional(row.unscheduledReason)};
  });
  const ops: BatchItem<'sqlite'>[] = [];
  for (const group of chunks(addedCategories, 10)) ops.push(db.insert(equipmentCategories).values(group));
  for (const group of chunks(addedPlaces, 10)) ops.push(db.insert(locations).values(group));
  for (const group of chunks(records, 5)) ops.push(db.insert(equipment).values(group));
  ops.push(db.insert(auditLogs).values(buildAuditLogInsertValues({
    actorUserId: actor.userId, actorUnitId: unitId, requestId, action: 'equipment:import',
    resourceType: 'equipment', resourceId: requestId, outcome: 'success',
    metadata: {eqIds: records.map(r => r.eqId), categories: addedCategories.length, locations: addedPlaces.length},
  })));
  try {
    await executeBatch(db, ops);
  } catch (err) {
    if (isUniqueConstraintError(err)) throw new ApiError(409, 'CONFLICT', 'מזהה קיים במערכת. הייבוא בוטל.');
    throw err;
  }
  return {entity: 'equipment', importedCount: rows.length, executedAtIso: now};
}
