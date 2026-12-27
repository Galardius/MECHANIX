import {z} from 'zod';
import type {EquipmentRecord} from '../types/domain';

const text = z.string().regex(/\S/);
const record = z.object({
  eqId: text, name: text, category: text, family: text,
  recordKind: z.enum(['individual', 'group']),
  quantity: z.number().int().positive(),
  manufacturer: text.optional(), model: text.optional(), serialNumber: text.optional(),
  assetNumber: text.optional(), qrCode: text.optional(),
  location: z.object({building: text, department: text, floor: text.optional(), room: text.optional()}),
  status: z.enum(['active', 'down', 'maintenance', 'archived']),
  isUnscheduled: z.boolean(),
  unscheduledReason: text.optional(), templateNote: text.optional(), isSyntheticDemo: z.boolean().optional(),
  scheduleSummary: z.object({
    schedId: text.optional(), frequency: z.enum(['monthly', 'quarterly', 'annual', 'exceptional']),
    policy: z.enum(['fixed_calendar', 'floating']), isExternalVendor: z.boolean(),
    nextDueIso: z.iso.date().optional(),
  }).optional(),
}).refine(e => e.recordKind !== 'individual' || e.quantity === 1, 'כמות שגויה לציוד בודד')
  .refine(e => !(e.isUnscheduled && e.scheduleSummary), 'ציוד ללא תזמון מכיל תזמון');

export const equipmentCatalogSchema: z.ZodType<readonly EquipmentRecord[]> = z.array(record)
  .refine(rows => new Set(rows.map(e => e.eqId.trim().toLowerCase())).size === rows.length,
    'מזהה ציוד כפול');

const optionalFilter = z.string().optional().catch(undefined);
export const equipmentSearch = z.object({
  q: z.union([z.string(), z.number(), z.boolean()]).transform(String).optional().catch(undefined),
  tab: z.enum(['equipment', 'families', 'locations']).optional().catch(undefined),
  family: optionalFilter, category: optionalFilter, location: optionalFilter,
  status: z.enum(['active', 'maintenance', 'down', 'archived']).optional().catch(undefined),
});
