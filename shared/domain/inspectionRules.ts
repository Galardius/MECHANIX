import type {
  EquipmentOperationalStatus,
  InspectionItemValue,
  InspectionResult,
  InspectionTemplate,
  UserRole,
} from '../types/domain';

export interface InspectionItemAnswer {
  readonly index: number;
  readonly value: InspectionItemValue;
  readonly note: string;
}

export interface InspectionValidationSummary {
  readonly canComplete: boolean;
  readonly result: InspectionResult | null;
  readonly requiresCorrectiveAction: boolean;
  readonly blockingReasons: readonly string[];
  readonly failedIndices: readonly number[];
  readonly missingRequiredIndices: readonly number[];
  readonly missingNaJustificationIndices: readonly number[];
}

/**
 * Enforces approved MECHANIX inspection domain rules:
 * - An inspection where all items are 'na' cannot be completed.
 * - Mandatory and critical items come strictly from the approved template.
 * - Any 'fail' item results in 'passed_with_issues' (never clean pass) and requires a separate CorrectiveAction.
 * - Signing never automatically changes equipment operational status.
 */
export function evaluateInspectionCompletion(
  template: InspectionTemplate,
  answers: readonly InspectionItemAnswer[],
): InspectionValidationSummary {
  const blockingReasons: string[] = [];
  const failedIndices: number[] = [];
  const missingRequiredIndices: number[] = [];
  const missingNaJustificationIndices: number[] = [];

  const answerMap = new Map<number, InspectionItemAnswer>();
  for (const ans of answers) {
    answerMap.set(ans.index, ans);
  }

  let answeredCount = 0;
  let naCount = 0;

  for (const item of template.items) {
    const ans = answerMap.get(item.index);
    const val = ans?.value ?? '';
    const note = (ans?.note ?? '').trim();

    if (val !== '') {
      answeredCount += 1;
    }

    if (val === 'na') {
      naCount += 1;
      if (template.requireNaJustification && note.length === 0) {
        missingNaJustificationIndices.push(item.index);
      }
    }

    if (val === 'fail') {
      failedIndices.push(item.index);
    }

    const isRequired =
      item.isMandatory ||
      item.isCritical ||
      template.mandatoryItemIndices.includes(item.index) ||
      template.criticalItemIndices.includes(item.index);

    if (isRequired && val === '') {
      missingRequiredIndices.push(item.index);
    }
  }

  if (answeredCount === 0) {
    blockingReasons.push('יש לסמן לפחות סעיף אחד לפני השלמת הביקורת.');
  }

  if (template.items.length > 0 && naCount === template.items.length) {
    blockingReasons.push('לא ניתן להשלים ביקורת כאשר כל הסעיפים מסומנים כ״לא רלוונטי״ (NA).');
  }

  if (missingRequiredIndices.length > 0) {
    blockingReasons.push(`חסרים ${missingRequiredIndices.length} סעיפי חובה מהתבנית שטרם מולאו.`);
  }

  if (missingNaJustificationIndices.length > 0) {
    blockingReasons.push(
      `נדרש נימוק ל־${missingNaJustificationIndices.length} סעיפים שסומנו כ״לא רלוונטי״.`,
    );
  }

  const canComplete = blockingReasons.length === 0;
  const result: InspectionResult | null = canComplete
    ? failedIndices.length > 0
      ? 'passed_with_issues'
      : 'passed'
    : null;

  return {
    canComplete,
    result,
    requiresCorrectiveAction: failedIndices.length > 0,
    blockingReasons,
    failedIndices,
    missingRequiredIndices,
    missingNaJustificationIndices,
  };
}

/**
 * Approved Return to Service authorization rules (AGENTS.md Decision 3):
 * - 'down' requires explicit manager or admin approval with rationale.
 * - 'maintenance' requires explicit technician, manager, or admin action with rationale.
 */
export function canAuthorizeReturnToService(
  role: UserRole,
  currentStatus: EquipmentOperationalStatus,
): boolean {
  if (currentStatus === 'down') {
    return role === 'manager' || role === 'admin';
  }
  if (currentStatus === 'maintenance') {
    return role === 'technician' || role === 'manager' || role === 'admin';
  }
  return false;
}
