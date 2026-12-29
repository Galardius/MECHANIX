import {z} from 'zod';
import {isValidIsoDate} from '../domain/clock';

const optionalTrimmed = z.string().trim().optional();

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .refine((val) => !val || isValidIsoDate(val), 'יש להזין תאריך תקין בפורמט YYYY-MM-DD.');

export const inspectionTemplateItemSchema = z.object({
  section: optionalTrimmed,
  label: z
    .string()
    .trim()
    .min(3, 'יש להזין תיאור לסעיף הביקורת (לפחות 3 תווים).')
    .max(220, 'תיאור הסעיף ארוך מדי.'),
  isMandatory: z.boolean(),
  isCritical: z.boolean(),
});

export const inspectionTemplateFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'יש להזין כותרת לתבנית הביקורת (לפחות 3 תווים).')
    .max(160, 'כותרת התבנית ארוכה מדי.'),
  model: z.enum(['single_equipment', 'fleet_round']),
  equipmentFamily: optionalTrimmed,
  requireNaJustification: z.boolean(),
  items: z
    .array(inspectionTemplateItemSchema)
    .min(1, 'תבנית ביקורת חייבת לכלול לפחות סעיף בדיקה אחד.'),
});

export type InspectionTemplateFormValues = z.infer<typeof inspectionTemplateFormSchema>;

export const knowledgeEntryFormSchema = z.object({
  kind: z.enum(['fault', 'guide']),
  title: z
    .string()
    .trim()
    .min(3, 'יש להזין כותרת לרשומה (לפחות 3 תווים).')
    .max(160, 'הכותרת ארוכה מדי.'),
  errorCode: optionalTrimmed,
  equipmentFamily: optionalTrimmed,
  relatedModel: optionalTrimmed,
  linkedEquipmentIds: z.array(z.string().trim()).optional(),
  summary: z
    .string()
    .trim()
    .min(3, 'יש להזין תקציר ותיאור (לפחות 3 תווים).')
    .max(1200, 'התקציר ארוך מדי.'),
  symptoms: z.array(z.string().trim()).optional(),
  possibleCauses: z.array(z.string().trim()).optional(),
  diagnosticSteps: z.array(z.string().trim()).optional(),
  resolutionInstructions: z.array(z.string().trim()).optional(),
  parts: optionalTrimmed,
  documentReferences: z.array(z.string().trim()).optional(),
});

export type KnowledgeEntryFormValues = z.infer<typeof knowledgeEntryFormSchema>;

export const contactFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'יש להזין שם איש קשר או מוקד (לפחות 2 תווים).')
      .max(120, 'השם ארוך מדי.'),
    roleTitle: z
      .string()
      .trim()
      .min(2, 'יש להזין תפקיד או תחום אחריות.')
      .max(120, 'תיאור התפקיד ארוך מדי.'),
    departmentOrVendor: z
      .string()
      .trim()
      .min(2, 'יש להזין שם מחלקה או ספק.')
      .max(120, 'שם המחלקה/ספק ארוך מדי.'),
    kind: z.enum(['department', 'vendor', 'service_provider']),
    phone: z
      .string()
      .trim()
      .max(60, 'מספר הטלפון ארוך מדי.')
      .refine(
        (val) => val === '' || val.length >= 5,
        'יש להזין מספר טלפון תקין (לפחות 5 תווים) או להשאיר ריק.',
      ),
    email: z
      .string()
      .trim()
      .optional()
      .refine(
        (val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        'יש להזין כתובת דוא״ל תקינה.',
      ),
    linkedEquipmentIds: z.array(z.string().trim()).optional(),
    serviceAgreementStartIso: optionalIsoDate,
    serviceAgreementEndIso: optionalIsoDate,
    notes: optionalTrimmed,
  })
  .refine(
    (data) =>
      !data.serviceAgreementStartIso ||
      !data.serviceAgreementEndIso ||
      data.serviceAgreementEndIso >= data.serviceAgreementStartIso,
    {
      message: 'תאריך סיום הסכם השירות אינו יכול להיות מוקדם מתאריך ההתחלה.',
      path: ['serviceAgreementEndIso'],
    },
  );

export type ContactFormValues = z.infer<typeof contactFormSchema>;

export const vendorCertificateBodySchema = z
  .object({
    vendorName: z.string().trim().min(2, 'יש להזין שם ספק (לפחות 2 תווים).').max(140),
    contactId: z.string().trim().max(120).optional(),
    linkedEquipmentIds: z.array(z.string().trim()).optional(),
    certificateType: z.string().trim().min(2, 'יש להזין סוג אישור.').max(140),
    certificateNumber: z.string().trim().min(2, 'יש להזין מספר אישור.').max(100),
    issuedIso: z
      .string()
      .trim()
      .refine((val) => isValidIsoDate(val), 'יש להזין תאריך הנפקה תקין בפורמט YYYY-MM-DD.'),
    expiresIso: z
      .string()
      .trim()
      .refine((val) => isValidIsoDate(val), 'יש להזין תאריך תפוגה תקין בפורמט YYYY-MM-DD.'),
    notes: optionalTrimmed,
  })
  .refine((data) => data.expiresIso >= data.issuedIso, {
    message: 'תאריך התפוגה אינו יכול להיות מוקדם מתאריך ההנפקה.',
    path: ['expiresIso'],
  });

export type VendorCertificateBodyValues = z.infer<typeof vendorCertificateBodySchema>;

export const certificateAlertWindowBodySchema = z.object({
  alertWindowDays: z
    .number({message: 'יש להזין מספר ימים תקין.'})
    .int('חלון ההתראה חייב להיות מספר שלם.')
    .min(1, 'חלון ההתראה חייב להיות לפחות יום אחד.')
    .max(365, 'חלון ההתראה מוגבל ל־365 ימים.'),
});

export type CertificateAlertWindowBodyValues = z.infer<typeof certificateAlertWindowBodySchema>;

export const correctiveActionUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'יש להזין כותרת תיאורית לפעולה המתקנת (לפחות 3 תווים).')
    .max(180, 'הכותרת ארוכה מדי.'),
  description: z.string().trim().min(3, 'יש להזין פירוט לליקוי.').max(1500, 'הפירוט ארוך מדי.'),
  severity: z.enum(['high', 'medium', 'low']),
  assigneeName: z.string().trim().min(2, 'יש להזין שם אחראי לטיפול.').max(100),
  dueIso: z
    .string()
    .trim()
    .refine((val) => isValidIsoDate(val), 'יש להזין תאריך יעד תקין בפורמט YYYY-MM-DD.'),
  resolutionNotes: optionalTrimmed,
});

export type CorrectiveActionUpdateValues = z.infer<typeof correctiveActionUpdateSchema>;
