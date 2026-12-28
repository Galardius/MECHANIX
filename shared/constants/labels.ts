import type {
  CorrectiveActionStatus,
  EquipmentOperationalStatus,
  InspectionResult,
  MaintenanceFrequency,
  SignatureStatus,
  TaskTimeRange,
  UserRole,
} from '../types/domain';

export const APP_BRAND_NAME = 'MECHANIX';
export const APP_DESCRIPTION_HE = 'פורטל ניהול ותחזוקת מערכות אלקטרו־מכניות';

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentOperationalStatus, string> = {
  active: 'תקין ופעיל',
  maintenance: 'בתחזוקה',
  down: 'מושבת',
  archived: 'בארכיון',
};

export const FREQUENCY_LABELS: Record<MaintenanceFrequency, string> = {
  monthly: 'חודשי',
  quarterly: 'תלת־חודשי',
  annual: 'שנתי',
  exceptional: 'חריג',
};

export const INSPECTION_RESULT_LABELS: Record<InspectionResult, string> = {
  passed: 'בוצעה ללא ליקויים',
  passed_with_issues: 'בוצעה עם ליקויים',
};

export const SIGNATURE_STATUS_LABELS: Record<SignatureStatus, string> = {
  draft: 'טיוטה',
  signed_and_filed: 'חתום ומתויק',
};

export const TASK_STATUS_LABELS: Record<CorrectiveActionStatus, string> = {
  open: 'פתוחה',
  in_progress: 'בטיפול',
  pending_approval: 'ממתינה לאישור',
  closed: 'הושלמה',
};

export const TASK_RANGE_LABELS: Record<TaskTimeRange, string> = {
  today: 'היום',
  week: 'השבוע',
  month: 'החודש',
  year: 'השנה',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'מנהל מערכת',
  manager: 'מנהל תחום',
  technician: 'טכנאי',
  viewer: 'צופה',
};

export const SCHEDULING_POLICY_LABELS = {
  fixed_calendar: 'לוח שנה קבוע',
  floating: 'צף (לפי ביצוע)',
} as const;

export const CERTIFICATE_STATUS_LABELS = {
  verified: 'מאומת ותקף',
  pending_verification: 'ממתין לאימות',
  expiring_soon: 'פוקע בקרוב',
  expired: 'פג תוקף',
} as const;

export const KNOWLEDGE_KIND_LABELS = {
  fault: 'ספר תקלות',
  guide: 'מדריך ונוהל',
} as const;

export const SEVERITY_LABELS = {
  high: 'גבוהה',
  medium: 'בינונית',
  low: 'נמוכה',
} as const;

export const HEBREW_MONTH_NAMES = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
] as const;

export const HEBREW_WEEKDAY_SHORT = [
  'א׳',
  'ב׳',
  'ג׳',
  'ד׳',
  'ה׳',
  'ו׳',
  'ש׳',
] as const;

export const CONTACT_KIND_LABELS = {
  department: 'מחלקה פנימית',
  service_provider: 'ספק שירות',
  vendor: 'ספק חוץ',
} as const;

export const INSPECTION_ITEM_LABELS = {
  pass: 'תקין',
  fail: 'ליקוי',
  na: 'לא רלוונטי',
  '': 'לא מולא',
} as const;

export const DOCUMENT_CATEGORY_LABELS = {
  manual: 'ספר יצרן והפעלה',
  schematic: 'שרטוט טכני וחשמל',
  safety_procedure: 'נוהל בטיחות',
  calibration_cert: 'תעודת כיול ובדיקה',
  service_report: 'דוח שירות ספק',
  warranty: 'תעודת אחריות והסכם',
  other: 'מסמך טכני אחר',
} as const;

export const IMPORT_ENTITY_LABELS = {
  equipment: 'ציוד ומכונות',
  departments: 'מחלקות',
  locations: 'מיקומים ומבנים',
  categories: 'קטגוריות ציוד',
  maintenance_schedules: 'תזמוני תחזוקה מונעת',
  contacts: 'אנשי קשר וספקים',
} as const;
