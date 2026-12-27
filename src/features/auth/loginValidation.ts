import {z} from 'zod';

export const loginCredentialsSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'יש להזין כתובת דוא״ל.')
    .email('יש להזין כתובת דוא״ל תקינה.'),
  password: z.string().min(1, 'יש להזין סיסמה.'),
});

export type LoginCredentialsFormValues = z.infer<typeof loginCredentialsSchema>;

export const verificationCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'יש להזין את קוד האימות.')
    .min(4, 'קוד האימות קצר מדי.'),
});

export type VerificationCodeFormValues = z.infer<typeof verificationCodeSchema>;

export const passwordResetRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'יש להזין כתובת דוא״ל.')
    .email('יש להזין כתובת דוא״ל תקינה.'),
});

export type PasswordResetRequestFormValues = z.infer<typeof passwordResetRequestSchema>;

export const passwordResetNewPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'הסיסמה החדשה חייבת להכיל לפחות 8 תווים.'),
    confirmPassword: z.string().min(1, 'יש לאשר את הסיסמה החדשה.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'הסיסמאות אינן תואמות.',
  });

export type PasswordResetNewPasswordFormValues = z.infer<typeof passwordResetNewPasswordSchema>;

interface ClerkLikeError {
  readonly code?: string;
  readonly message?: string;
  readonly longMessage?: string;
}

const CLERK_ERROR_MESSAGES_HE: Readonly<Record<string, string>> = {
  form_identifier_not_found: 'כתובת הדוא״ל או הסיסמה שגויים.',
  form_password_incorrect: 'כתובת הדוא״ל או הסיסמה שגויים.',
  form_param_format_invalid: 'פורמט הנתונים שהוזן אינו תקין.',
  form_code_incorrect: 'קוד האימות שהוזן שגוי. יש לנסות שוב.',
  verification_expired: 'תוקף קוד האימות פג. יש לבקש קוד חדש.',
  verification_failed: 'אימות הקוד נכשל. יש לבדוק את הקוד ולנסות שוב.',
  verification_max_attempts_reached: 'בוצעו יותר מדי ניסיונות אימות. יש לבקש קוד חדש או לנסות מאוחר יותר.',
  form_password_pwned: 'הסיסמה אינה בטוחה מספיק לשימוש. יש לבחור סיסמה אחרת.',
  form_password_length_too_short: 'הסיסמה קצרה מדי בהתאם למדיניות האבטחה.',
  form_password_validation_failed: 'הסיסמה אינה עומדת בדרישות האבטחה.',
  too_many_requests: 'בוצעו יותר מדי ניסיונות. יש להמתין מספר דקות ולנסות שוב.',
  user_locked: 'החשבון ננעל זמנית עקב ריבוי ניסיונות שגויים. יש לנסות שוב מאוחר יותר.',
  strategy_for_user_invalid: 'שיטת הכניסה המבוקשת אינה זמינה עבור חשבון זה.',
  session_exists: 'כבר קיים מושב פעיל בדפדפן. יש לרענן את העמוד.',
  network_error: 'אירעה שגיאת תקשורת. יש לבדוק את החיבור ולנסות שוב.',
  captcha_invalid: 'נדרש אימות אבטחה נוסף. יש לרענן ולנסות שוב.',
  captcha_missing_token: 'נדרש אימות אבטחה נוסף. יש להמתין רגע ולנסות שוב.',
};

/**
 * Translates Clerk SDK error codes into clear, concise, non-enumerating Hebrew messages.
 * Never returns raw tokens or internal stack traces.
 */
export function mapClerkErrorToHebrew(error: ClerkLikeError | null | undefined, fallback?: string): string {
  const code = error?.code?.trim();
  if (code && CLERK_ERROR_MESSAGES_HE[code]) {
    return CLERK_ERROR_MESSAGES_HE[code];
  }
  return fallback ?? 'לא ניתן להשלים את הכניסה כעת. יש לבדוק את הפרטים ולנסות שוב.';
}
