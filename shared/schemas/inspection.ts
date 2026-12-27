import {z} from 'zod';
import {isValidIsoDate} from '../domain/clock';

export const inspectionItemSchema = z.object({
  index: z.number().int().nonnegative(),
  value: z.enum(['pass', 'fail', 'na', '']),
  note: z.string().max(400, 'הערה מוגבלת ל־400 תווים'),
});

export const inspectionPreviewFormSchema = z.object({
  eqId: z.string().min(1, 'יש לבחור ציוד לביקורת'),
  inspectionDate: z
    .string()
    .min(1, 'יש להזין תאריך ביקורת')
    .refine(isValidIsoDate, 'תאריך ביקורת אינו תקין'),
  technicianName: z.string().min(2, 'יש להזין שם מבצע'),
  items: z.array(inspectionItemSchema).min(1),
  generalNotes: z.string().max(1000, 'הערות כלליות מוגבלות ל־1000 תווים'),
  signatureName: z.string().trim().min(1, 'נדרשת חתימה מפורשת להשלמת תצוגת הביקורת'),
});

export type InspectionPreviewFormValues = z.infer<typeof inspectionPreviewFormSchema>;
