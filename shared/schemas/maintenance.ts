import {z} from 'zod';
import {isValidIsoDate} from '../domain/clock';

const optionalTrimmed = z.string().trim().optional();

const isoDateField = z
  .string()
  .trim()
  .refine((val) => isValidIsoDate(val), 'יש להזין תאריך תקין בפורמט YYYY-MM-DD.');

export const maintenanceScheduleFormSchema = z.object({
  eqId: z.string().trim().min(1, 'יש לבחור ציוד לשיוך התזמון.'),
  title: z
    .string()
    .trim()
    .min(3, 'יש להזין כותרת תיאורית לתזמון (לפחות 3 תווים).')
    .max(140, 'כותרת התזמון ארוכה מדי.'),
  frequency: z.enum(['monthly', 'quarterly', 'annual', 'exceptional']),
  policy: z.enum(['fixed_calendar', 'floating']),
  isExternalVendor: z.boolean(),
  anchorIso: isoDateField,
  nextDueIso: isoDateField,
  templateNote: optionalTrimmed,
});

export type MaintenanceScheduleFormValues = z.infer<typeof maintenanceScheduleFormSchema>;
