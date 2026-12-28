import {z} from 'zod';
import {isValidIsoDate} from '../domain/clock';

const optTrimmed = z
  .string()
  .trim()
  .transform((v) => (v.length > 0 ? v : undefined))
  .optional();

const safeHttpUrlSchema = z
  .string()
  .trim()
  .transform((v) => (v.length > 0 ? v : undefined))
  .optional()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    {message: 'כתובת הקישור חייבת להתחיל ב־https:// או http:// בלבד.'},
  );

export const documentCategorySchema = z.enum([
  'manual',
  'schematic',
  'safety_procedure',
  'calibration_cert',
  'service_report',
  'warranty',
  'other',
]);

export const technicalDocumentFormSchema = z.object({
  title: z.string().trim().min(2, 'יש להזין כותרת מסמך (לפחות 2 תווים).').max(180),
  category: documentCategorySchema,
  referenceCode: optTrimmed,
  version: z.string().trim().min(1, 'יש להזין מהדורה / גרסת מסמך.').max(40),
  documentDateIso: z
    .string()
    .trim()
    .refine((v) => isValidIsoDate(v), {message: 'תאריך המסמך אינו תקין (YYYY-MM-DD).'}),
  description: optTrimmed,
  linkedEquipmentIds: z.array(z.string().trim().min(1)).default([]),
  linkedContactId: optTrimmed,
  supplierName: optTrimmed,
  externalUrl: safeHttpUrlSchema,
  fileName: optTrimmed,
});

export type TechnicalDocumentFormValues = z.infer<typeof technicalDocumentFormSchema>;

export const notificationPreferencesSchema = z.object({
  overdueMaintenanceAlerts: z.boolean(),
  inspectionDeficiencyAlerts: z.boolean(),
  certificateExpiryAlerts: z.boolean(),
  returnToServiceNotifications: z.boolean(),
});

export type NotificationPreferencesValues = z.infer<typeof notificationPreferencesSchema>;
