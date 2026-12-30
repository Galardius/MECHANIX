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
  serviceVendor: z.string().optional(),
  technicalSpec: z.string().optional(),
  coverageStatus: z.string().optional(),
  formCode: z.string().optional(),
  maintenancePolicy: z.string().optional(),
  notes: z.string().optional(),
  previousStatusBeforeArchive: z.enum(['active', 'down', 'maintenance']).optional(),
  archivedAtIso: text.optional(),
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
  tab: z.enum(['equipment', 'mapping', 'families', 'locations']).optional().catch(undefined),
  family: optionalFilter, category: optionalFilter, location: optionalFilter,
  status: z.enum(['active', 'maintenance', 'down', 'archived']).optional().catch(undefined),
});

const optionalTrimmed = z.string().trim().optional();

export const equipmentFormSchema = z
  .object({
    eqId: z
      .string()
      .trim()
      .min(2, 'יש להזין מזהה ציוד (לפחות 2 תווים).')
      .max(40, 'מזהה הציוד ארוך מדי (עד 40 תווים).')
      .regex(/^[A-Za-z0-9._-]+$/, 'מזהה ציוד יכול להכיל אותיות באנגלית, ספרות, נקודה או מקף בלבד.'),
    name: z.string().trim().min(2, 'יש להזין שם ציוד (לפחות 2 תווים).').max(120, 'שם הציוד ארוך מדי.'),
    family: z.string().trim().min(2, 'יש להזין משפחת ציוד.').max(80, 'שם המשפחה ארוך מדי.'),
    category: z.string().trim().min(2, 'יש לבחור או להזין קטגוריה.').max(80, 'שם הקטגוריה ארוך מדי.'),
    recordKind: z.enum(['individual', 'group']),
    quantity: z
      .number({message: 'יש להזין כמות מספרית תקינה.'})
      .int('הכמות חייבת להיות מספר שלם.')
      .min(1, 'הכמות חייבת להיות לפחות 1.')
      .max(9999, 'הכמות שהוזנה חורגת מהטווח המותר.'),
    manufacturer: optionalTrimmed,
    model: optionalTrimmed,
    serialNumber: optionalTrimmed,
    assetNumber: optionalTrimmed,
    qrCode: optionalTrimmed,
    building: z.string().trim().min(2, 'יש להזין מבנה.').max(80, 'שם המבנה ארוך מדי.'),
    floor: optionalTrimmed,
    department: z.string().trim().min(2, 'יש להזין מחלקה.').max(80, 'שם המחלקה ארוך מדי.'),
    room: optionalTrimmed,
    status: z.enum(['active', 'maintenance', 'down', 'archived']),
    isUnscheduled: z.boolean(),
    unscheduledReason: optionalTrimmed,
    templateNote: optionalTrimmed,
  })
  .refine((data) => data.recordKind !== 'individual' || data.quantity === 1, {
    message: 'עבור ציוד בודד הכמות חייבת להיות 1. להזנת כמות גדולה מ־1 יש לבחור ״קבוצת ציוד״.',
    path: ['quantity'],
  });

export type EquipmentFormValues = z.infer<typeof equipmentFormSchema>;

export const managedLocationFormSchema = z.object({
  building: z.string().trim().min(2, 'יש להזין שם מבנה (לפחות 2 תווים).').max(80, 'שם המבנה ארוך מדי.'),
  department: z.string().trim().min(2, 'יש להזין שם מחלקה (לפחות 2 תווים).').max(80, 'שם המחלקה ארוך מדי.'),
  floor: optionalTrimmed,
  room: optionalTrimmed,
});

export type ManagedLocationFormValues = z.infer<typeof managedLocationFormSchema>;

export const managedCategoryFormSchema = z.object({
  name: z.string().trim().min(2, 'יש להזין שם קטגוריה (לפחות 2 תווים).').max(80, 'שם הקטגוריה ארוך מדי.'),
  defaultFamily: optionalTrimmed,
});

export type ManagedCategoryFormValues = z.infer<typeof managedCategoryFormSchema>;
