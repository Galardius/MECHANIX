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
