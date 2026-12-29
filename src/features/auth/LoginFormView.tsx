import * as React from 'react';
import {ArrowLeft, Eye, EyeOff, LockKeyhole, Mail} from 'lucide-react';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {ICON_STROKE_WIDTH} from '@/components/navigation/navIcons';
import {AuthField} from './AuthField';
import {AuthCardShell, AuthCenteredLayout} from './AuthStatusScreen';
import {
  loginCredentialsSchema,
  passwordResetRequestSchema,
  type LoginCredentialsFormValues,
} from './loginValidation';

export interface LoginFormViewProps {
  readonly onSubmitCredentials: (values: LoginCredentialsFormValues) => Promise<void> | void;
  readonly onForgotPassword?: () => void;
  readonly isSubmitting?: boolean;
  readonly serverError?: string | null;
  readonly notice?: string | null;
  readonly initialEmail?: string;
  readonly footerNote?: React.ReactNode;
}

/**
 * Official MECHANIX login screen view (single refined card, native Hebrew RTL).
 * Uses Mail and LockKeyhole icons on the right edge (RTL start), password visibility
 * toggle on the left edge (RTL end), and 48px primary controls across desktop & mobile.
 */
export function LoginFormView({
  onSubmitCredentials,
  onForgotPassword,
  isSubmitting = false,
  serverError = null,
  notice = null,
  initialEmail = '',
  footerNote,
}: LoginFormViewProps) {
  const [email, setEmail] = React.useState(initialEmail);
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    email?: string;
    password?: string;
  }>({});

  const emailErrorId = 'login-email-error';
  const passwordErrorId = 'login-password-error';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const parsed = loginCredentialsSchema.safeParse({email, password});
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      });
      return;
    }
    setFieldErrors({});
    await onSubmitCredentials(parsed.data);
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (fieldErrors.email) {
      setFieldErrors((prev) => ({...prev, email: undefined}));
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({...prev, password: undefined}));
    }
  };

  return (
    <AuthCenteredLayout footerNote={footerNote}>
      <AuthCardShell
        title="כניסה למערכת"
        subtitle="ניהול תחזוקה, ביקורות וציוד"
        stepKey="sign-in"
      >
        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          {notice ? (
            <Alert variant="info" className="mech-animate-fade mb-4">
              {notice}
            </Alert>
          ) : null}

          {serverError ? (
            <Alert variant="error" className="mech-animate-fade mb-4">
              {serverError}
            </Alert>
          ) : null}

          <AuthField
            label="כתובת דוא״ל"
            htmlFor="login-email"
            error={fieldErrors.email}
            errorId={emailErrorId}
          >
            <div className="group relative" dir="rtl">
              <Mail
                className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                strokeWidth={ICON_STROKE_WIDTH}
                aria-hidden="true"
              />
              <Input
                id="login-email"
                name="email"
                type="email"
                dir="ltr"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(e) => handleEmailChange(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email) || undefined}
                aria-describedby={fieldErrors.email ? emailErrorId : undefined}
                disabled={isSubmitting}
                placeholder="name@organization.org"
                className="mech-auth-input min-h-[var(--control-h-md)] ps-3.5 pe-10 text-right lg:min-h-[var(--control-h-lg)]"
              />
            </div>
          </AuthField>

          <AuthField
            label="סיסמה"
            htmlFor="login-password"
            error={fieldErrors.password}
            errorId={passwordErrorId}
          >
            <div className="group relative" dir="rtl">
              <LockKeyhole
                className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                strokeWidth={ICON_STROKE_WIDTH}
                aria-hidden="true"
              />
              <Input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                value={password}
                onChange={(e) => handlePasswordChange(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password) || undefined}
                aria-describedby={fieldErrors.password ? passwordErrorId : undefined}
                disabled={isSubmitting}
                className="mech-auth-input min-h-[var(--control-h-md)] ps-11 pe-10 text-right lg:min-h-[var(--control-h-lg)]"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'הסתרת סיסמה' : 'הצגת סיסמה'}
                aria-pressed={showPassword}
                disabled={isSubmitting}
                className="absolute inset-y-0 end-0 h-full min-h-0 min-w-[var(--control-h-md)] text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:bg-transparent hover:text-foreground lg:min-w-[var(--control-h-lg)]"
              >
                {showPassword ? (
                  <EyeOff
                    className="h-[var(--icon-sm)] w-[var(--icon-sm)]"
                    strokeWidth={ICON_STROKE_WIDTH}
                    aria-hidden="true"
                  />
                ) : (
                  <Eye
                    className="h-[var(--icon-sm)] w-[var(--icon-sm)]"
                    strokeWidth={ICON_STROKE_WIDTH}
                    aria-hidden="true"
                  />
                )}
              </Button>
            </div>
          </AuthField>

          <div className="pt-1">
            <Button
              type="submit"
              loading={isSubmitting}
              className="group min-h-[var(--control-h-md)] w-full lg:min-h-[var(--control-h-lg)]"
            >
              <span>כניסה</span>
              <ArrowLeft
                className="h-4 w-4 transition-transform duration-[var(--duration-fast)] group-hover:-translate-x-0.5"
                strokeWidth={ICON_STROKE_WIDTH}
                aria-hidden="true"
              />
            </Button>

            {onForgotPassword ? (
              <div className="mt-3.5 flex justify-center">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={onForgotPassword}
                  disabled={isSubmitting}
                  className="h-auto px-2 py-1 text-[length:var(--fs-secondary)] text-muted-foreground hover:text-[var(--interactive-fg)]"
                >
                  שכחת סיסמה?
                </Button>
              </div>
            ) : null}
          </div>
        </form>
      </AuthCardShell>
    </AuthCenteredLayout>
  );
}

export interface PasswordRecoveryViewProps {
  readonly initialEmail?: string;
  readonly onSubmitEmail: (email: string) => Promise<void> | void;
  readonly onBackToSignIn: () => void;
  readonly isSubmitting?: boolean;
  readonly serverError?: string | null;
  readonly notice?: string | null;
  readonly footerNote?: React.ReactNode;
}

/**
 * Shared password recovery request screen maintaining exact visual parity with LoginFormView.
 */
export function PasswordRecoveryView({
  initialEmail = '',
  onSubmitEmail,
  onBackToSignIn,
  isSubmitting = false,
  serverError = null,
  notice = null,
  footerNote,
}: PasswordRecoveryViewProps) {
  const [email, setEmail] = React.useState(initialEmail);
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const emailErrorId = 'reset-email-error';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const parsed = passwordResetRequestSchema.safeParse({email});
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.email?.[0] ?? 'יש להזין כתובת דוא״ל תקינה.');
      return;
    }
    setFieldError(null);
    await onSubmitEmail(parsed.data.email);
  };

  return (
    <AuthCenteredLayout footerNote={footerNote}>
      <AuthCardShell
        title="איפוס סיסמה"
        subtitle="נשלח קוד חד־פעמי לכתובת הרשומה"
        stepKey="reset-request"
      >
        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          {notice ? (
            <Alert variant="info" className="mech-animate-fade mb-4">
              {notice}
            </Alert>
          ) : null}

          {serverError ? (
            <Alert variant="error" className="mech-animate-fade mb-4">
              {serverError}
            </Alert>
          ) : null}

          <AuthField
            label="כתובת דוא״ל"
            htmlFor="reset-email"
            error={fieldError ?? undefined}
            errorId={emailErrorId}
          >
            <div className="group relative" dir="rtl">
              <Mail
                className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                strokeWidth={ICON_STROKE_WIDTH}
                aria-hidden="true"
              />
              <Input
                id="reset-email"
                name="email"
                type="email"
                dir="ltr"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                aria-invalid={Boolean(fieldError) || undefined}
                aria-describedby={fieldError ? emailErrorId : undefined}
                disabled={isSubmitting}
                placeholder="name@organization.org"
                className="mech-auth-input min-h-[var(--control-h-md)] ps-3.5 pe-10 text-right lg:min-h-[var(--control-h-lg)]"
              />
            </div>
          </AuthField>

          <div className="pt-1">
            <Button
              type="submit"
              loading={isSubmitting}
              className="min-h-[var(--control-h-md)] w-full lg:min-h-[var(--control-h-lg)]"
            >
              שליחת קוד איפוס
            </Button>

            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={onBackToSignIn}
                disabled={isSubmitting}
                className="h-auto px-2 py-1 text-[length:var(--fs-secondary)] text-muted-foreground hover:text-[var(--interactive-fg)]"
              >
                חזרה לכניסה
              </Button>
            </div>
          </div>
        </form>
      </AuthCardShell>
    </AuthCenteredLayout>
  );
}
