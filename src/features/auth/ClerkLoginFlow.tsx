import * as React from 'react';
import {KeyRound, LockKeyhole} from 'lucide-react';
import {useSignIn} from '@clerk/react';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {ICON_STROKE_WIDTH} from '@/components/navigation/navIcons';
import {AuthField} from './AuthField';
import {AuthCardShell, AuthCenteredLayout} from './AuthStatusScreen';
import {LoginFormView, PasswordRecoveryView} from './LoginFormView';
import {
  mapClerkErrorToHebrew,
  passwordResetNewPasswordSchema,
  verificationCodeSchema,
  type LoginCredentialsFormValues,
} from './loginValidation';

type FlowStep =
  | 'sign_in'
  | 'verify_challenge'
  | 'reset_request'
  | 'reset_verify'
  | 'reset_password';

type ChallengeMethod = 'email_code' | 'phone_code' | 'totp' | 'backup_code';

const CHALLENGE_COPY: Readonly<Record<ChallengeMethod, {title: string; label: string; hint: string}>> = {
  email_code: {
    title: 'אימות כניסה',
    label: 'קוד אימות',
    hint: 'הזינו את הקוד שנשלח לכתובת הדוא״ל שלכם.',
  },
  phone_code: {
    title: 'אימות כניסה',
    label: 'קוד אימות',
    hint: 'הזינו את הקוד שנשלח לטלפון שלכם.',
  },
  totp: {
    title: 'אימות דו־שלבי',
    label: 'קוד אימות',
    hint: 'הזינו את הקוד מאפליקציית האימות.',
  },
  backup_code: {
    title: 'אימות באמצעות קוד גיבוי',
    label: 'קוד גיבוי',
    hint: 'הזינו אחד מקודי הגיבוי השמורים.',
  },
};

export interface ClerkLoginFlowProps {
  readonly onAuthenticated: () => void;
}

/**
 * Custom Clerk Core 3 authentication flow (`useSignIn`) bound to MECHANIX's refined Auth UI.
 * Enforces explicit session exchange with MECHANIX backend after Clerk sign-in completes.
 * Supports MFA (`needs_second_factor`), device trust (`needs_client_trust`), and email password reset.
 */
export function ClerkLoginFlow({onAuthenticated}: ClerkLoginFlowProps) {
  const {signIn, fetchStatus} = useSignIn();
  const auth = useAppAuth();

  const [step, setStep] = React.useState<FlowStep>('sign_in');
  const [challengeMethod, setChallengeMethod] = React.useState<ChallengeMethod>('email_code');
  const [email, setEmail] = React.useState('');
  const [code, setCode] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = React.useState<string | null>(null);
  const [isExchanging, setIsExchanging] = React.useState(false);

  const isBusy = fetchStatus === 'fetching' || isExchanging;

  const finalizeAndExchange = React.useCallback(async () => {
    setIsExchanging(true);
    setError(null);
    try {
      const {error: finalizeError} = await signIn.finalize();
      if (finalizeError) {
        setError(mapClerkErrorToHebrew(finalizeError));
        return;
      }
      const exchanged = await auth.exchangeAfterSignIn();
      if (exchanged) {
        onAuthenticated();
      }
    } finally {
      setIsExchanging(false);
    }
  }, [auth, onAuthenticated, signIn]);

  const enterChallengeStep = React.useCallback(async () => {
    const factors = signIn.supportedSecondFactors ?? [];
    const hasEmail = factors.some((f) => f.strategy === 'email_code');
    const hasPhone = factors.some((f) => f.strategy === 'phone_code');
    const hasTotp = factors.some((f) => f.strategy === 'totp');
    const hasBackup = factors.some((f) => f.strategy === 'backup_code');

    let selected: ChallengeMethod = 'email_code';
    if (hasTotp) selected = 'totp';
    else if (hasEmail) selected = 'email_code';
    else if (hasPhone) selected = 'phone_code';
    else if (hasBackup) selected = 'backup_code';

    setChallengeMethod(selected);
    setCode('');
    setFieldError(null);
    setError(null);
    setNotice(null);

    if (selected === 'email_code') {
      const {error: sendErr} = await signIn.mfa.sendEmailCode();
      if (sendErr) {
        setError(mapClerkErrorToHebrew(sendErr));
      } else {
        setNotice('קוד אימות נשלח לכתובת הדוא״ל שלכם.');
      }
    } else if (selected === 'phone_code') {
      const {error: sendErr} = await signIn.mfa.sendPhoneCode();
      if (sendErr) {
        setError(mapClerkErrorToHebrew(sendErr));
      } else {
        setNotice('קוד אימות נשלח לטלפון שלכם.');
      }
    }

    setStep('verify_challenge');
  }, [signIn]);

  const handleBackToSignIn = React.useCallback(async () => {
    await signIn.reset();
    setStep('sign_in');
    setCode('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setNotice(null);
    setFieldError(null);
    setConfirmPasswordError(null);
  }, [signIn]);

  const handleSignIn = async (values: LoginCredentialsFormValues) => {
    setEmail(values.email);
    setError(null);
    setNotice(null);

    const {error: passwordError} = await signIn.password({
      emailAddress: values.email,
      password: values.password,
    });

    if (passwordError) {
      setError(mapClerkErrorToHebrew(passwordError));
      return;
    }

    if (signIn.status === 'complete') {
      await finalizeAndExchange();
      return;
    }

    if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
      await enterChallengeStep();
      return;
    }

    setError('נדרש שלב אימות נוסף שלא הושלם. יש לנסות שוב או לפנות למנהל המערכת.');
  };

  const handleVerifyChallenge = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;
    const parsed = verificationCodeSchema.safeParse({code});
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.code?.[0] ?? 'יש להזין קוד אימות תקין.');
      return;
    }

    setFieldError(null);
    setError(null);
    setNotice(null);

    let result: {error: {code?: string; message?: string; longMessage?: string} | null};
    if (challengeMethod === 'totp') {
      result = await signIn.mfa.verifyTOTP({code: parsed.data.code});
    } else if (challengeMethod === 'backup_code') {
      result = await signIn.mfa.verifyBackupCode({code: parsed.data.code});
    } else if (challengeMethod === 'phone_code') {
      result = await signIn.mfa.verifyPhoneCode({code: parsed.data.code});
    } else {
      result = await signIn.mfa.verifyEmailCode({code: parsed.data.code});
    }

    if (result.error) {
      setError(mapClerkErrorToHebrew(result.error));
      return;
    }

    if (signIn.status === 'complete') {
      await finalizeAndExchange();
      return;
    }

    setError('לא ניתן להשלים את האימות כעת. יש לנסות שוב.');
  };

  const handleResendChallengeCode = async () => {
    if (isBusy) return;
    setError(null);
    setNotice(null);
    if (challengeMethod === 'phone_code') {
      const {error: resendErr} = await signIn.mfa.sendPhoneCode();
      if (resendErr) setError(mapClerkErrorToHebrew(resendErr));
      else setNotice('נשלח קוד אימות חדש.');
    } else if (challengeMethod === 'email_code') {
      const {error: resendErr} = await signIn.mfa.sendEmailCode();
      if (resendErr) setError(mapClerkErrorToHebrew(resendErr));
      else setNotice('נשלח קוד אימות חדש לכתובת הדוא״ל.');
    }
  };

  const handleResetRequest = async (targetEmail: string) => {
    setError(null);
    setNotice(null);

    await signIn.reset();
    const {error: createErr} = await signIn.create({identifier: targetEmail});
    if (createErr) {
      setError(mapClerkErrorToHebrew(createErr));
      return;
    }

    const {error: sendErr} = await signIn.resetPasswordEmailCode.sendCode();
    if (sendErr) {
      setError(mapClerkErrorToHebrew(sendErr));
      return;
    }

    setEmail(targetEmail);
    setCode('');
    setNotice('אם הכתובת קיימת במערכת, נשלח אליה קוד לאיפוס סיסמה.');
    setStep('reset_verify');
  };

  const handleResetVerify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;
    const parsed = verificationCodeSchema.safeParse({code});
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.code?.[0] ?? 'יש להזין קוד אימות תקין.');
      return;
    }

    setFieldError(null);
    setError(null);
    setNotice(null);

    const {error: verifyErr} = await signIn.resetPasswordEmailCode.verifyCode({
      code: parsed.data.code,
    });
    if (verifyErr) {
      setError(mapClerkErrorToHebrew(verifyErr));
      return;
    }

    if (signIn.status === 'needs_new_password') {
      setNewPassword('');
      setConfirmPassword('');
      setStep('reset_password');
      return;
    }

    setError('לא ניתן לאמת את הקוד כעת. יש לנסות שוב.');
  };

  const handleResetSubmitPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;
    const parsed = passwordResetNewPasswordSchema.safeParse({
      password: newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldError(flattened.password?.[0] ?? null);
      setConfirmPasswordError(flattened.confirmPassword?.[0] ?? null);
      return;
    }

    setFieldError(null);
    setConfirmPasswordError(null);
    setError(null);

    const {error: submitErr} = await signIn.resetPasswordEmailCode.submitPassword({
      password: parsed.data.password,
    });
    if (submitErr) {
      setError(mapClerkErrorToHebrew(submitErr));
      return;
    }

    if (signIn.status === 'complete') {
      await finalizeAndExchange();
      return;
    }

    setNotice('הסיסמה עודכנה. ניתן להיכנס כעת עם הסיסמה החדשה.');
    setStep('sign_in');
  };

  if (step === 'sign_in') {
    return (
      <LoginFormView
        onSubmitCredentials={handleSignIn}
        onForgotPassword={() => {
          setError(null);
          setNotice(null);
          setFieldError(null);
          setStep('reset_request');
        }}
        isSubmitting={isBusy}
        serverError={error}
        notice={notice}
        initialEmail={email}
      />
    );
  }

  if (step === 'reset_request') {
    return (
      <PasswordRecoveryView
        initialEmail={email}
        onSubmitEmail={handleResetRequest}
        onBackToSignIn={() => void handleBackToSignIn()}
        isSubmitting={isBusy}
        serverError={error}
        notice={notice}
      />
    );
  }

  if (step === 'verify_challenge') {
    const copy = CHALLENGE_COPY[challengeMethod];
    const canResend = challengeMethod === 'email_code' || challengeMethod === 'phone_code';
    const hasBackup = (signIn.supportedSecondFactors ?? []).some((f) => f.strategy === 'backup_code');

    return (
      <AuthCenteredLayout>
        <AuthCardShell title={copy.title} stepKey={`challenge-${challengeMethod}`}>
          <form onSubmit={(e) => void handleVerifyChallenge(e)} noValidate>
            {notice ? (
              <Alert variant="info" className="mech-animate-fade mb-4">
                {notice}
              </Alert>
            ) : null}
            {error ? (
              <Alert variant="error" className="mech-animate-fade mb-4">
                {error}
              </Alert>
            ) : null}

            <AuthField
              label={copy.label}
              htmlFor="login-challenge-code"
              hint={copy.hint}
              error={fieldError ?? undefined}
              errorId="login-challenge-error"
            >
              <div className="group relative" dir="rtl">
                <KeyRound
                  className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                  strokeWidth={ICON_STROKE_WIDTH}
                  aria-hidden="true"
                />
                <Input
                  id="login-challenge-code"
                  dir="ltr"
                  inputMode={challengeMethod === 'backup_code' ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (fieldError) setFieldError(null);
                  }}
                  aria-invalid={Boolean(fieldError) || undefined}
                  aria-describedby={fieldError ? 'login-challenge-error' : undefined}
                  disabled={isBusy}
                  className="mech-auth-input mech-code min-h-[var(--control-h-lg)] ps-3.5 pe-10 text-start lg:min-h-[var(--control-h-xl)]"
                />
              </div>
            </AuthField>

            <div className="space-y-2.5 pt-1">
              <Button
                type="submit"
                loading={isBusy}
                className="min-h-[var(--control-h-lg)] w-full lg:min-h-[var(--control-h-xl)]"
              >
                אימות וכניסה
              </Button>

              {canResend ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleResendChallengeCode()}
                  disabled={isBusy}
                  className="min-h-[var(--control-h-lg)] w-full lg:min-h-[var(--control-h-xl)]"
                >
                  שליחת קוד חדש
                </Button>
              ) : null}

              {hasBackup && challengeMethod !== 'backup_code' ? (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setChallengeMethod('backup_code');
                      setCode('');
                      setError(null);
                      setNotice(null);
                    }}
                    className="h-auto px-2 py-1 text-[length:var(--fs-secondary)] text-muted-foreground hover:text-[var(--interactive-fg)]"
                  >
                    שימוש בקוד גיבוי
                  </Button>
                </div>
              ) : null}

              <div className="flex justify-center pt-1">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => void handleBackToSignIn()}
                  disabled={isBusy}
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

  if (step === 'reset_verify') {
    return (
      <AuthCenteredLayout>
        <AuthCardShell title="אימות קוד איפוס" stepKey="reset-verify">
          <form onSubmit={(e) => void handleResetVerify(e)} noValidate>
            {notice ? (
              <Alert variant="info" className="mech-animate-fade mb-4">
                {notice}
              </Alert>
            ) : null}
            {error ? (
              <Alert variant="error" className="mech-animate-fade mb-4">
                {error}
              </Alert>
            ) : null}

            <AuthField
              label="קוד אימות"
              htmlFor="reset-code"
              error={fieldError ?? undefined}
              errorId="reset-code-error"
            >
              <div className="group relative" dir="rtl">
                <KeyRound
                  className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                  strokeWidth={ICON_STROKE_WIDTH}
                  aria-hidden="true"
                />
                <Input
                  id="reset-code"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (fieldError) setFieldError(null);
                  }}
                  aria-invalid={Boolean(fieldError) || undefined}
                  aria-describedby={fieldError ? 'reset-code-error' : undefined}
                  disabled={isBusy}
                  className="mech-auth-input mech-code min-h-[var(--control-h-lg)] ps-3.5 pe-10 text-start lg:min-h-[var(--control-h-xl)]"
                />
              </div>
            </AuthField>

            <div className="pt-1">
              <Button
                type="submit"
                loading={isBusy}
                className="min-h-[var(--control-h-lg)] w-full lg:min-h-[var(--control-h-xl)]"
              >
                המשך
              </Button>
              <div className="mt-4 flex justify-center">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => void handleBackToSignIn()}
                  disabled={isBusy}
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

  return (
    <AuthCenteredLayout>
      <AuthCardShell title="בחירת סיסמה חדשה" stepKey="reset-password">
        <form onSubmit={(e) => void handleResetSubmitPassword(e)} noValidate>
          {error ? (
            <Alert variant="error" className="mech-animate-fade mb-4">
              {error}
            </Alert>
          ) : null}

          <AuthField
            label="סיסמה חדשה"
            htmlFor="reset-new-password"
            error={fieldError ?? undefined}
            errorId="reset-new-password-error"
          >
            <div className="group relative" dir="rtl">
              <LockKeyhole
                className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                strokeWidth={ICON_STROKE_WIDTH}
                aria-hidden="true"
              />
              <Input
                id="reset-new-password"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                aria-invalid={Boolean(fieldError) || undefined}
                aria-describedby={fieldError ? 'reset-new-password-error' : undefined}
                disabled={isBusy}
                className="mech-auth-input min-h-[var(--control-h-lg)] ps-3.5 pe-10 text-start lg:min-h-[var(--control-h-xl)]"
              />
            </div>
          </AuthField>

          <AuthField
            label="אימות סיסמה חדשה"
            htmlFor="reset-confirm-password"
            error={confirmPasswordError ?? undefined}
            errorId="reset-confirm-password-error"
          >
            <div className="group relative" dir="rtl">
              <LockKeyhole
                className="pointer-events-none absolute start-3.5 top-1/2 h-[var(--icon-sm)] w-[var(--icon-sm)] -translate-y-1/2 text-muted-foreground transition-colors duration-[var(--duration-fast)] group-focus-within:text-[var(--interactive-fg)]"
                strokeWidth={ICON_STROKE_WIDTH}
                aria-hidden="true"
              />
              <Input
                id="reset-confirm-password"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (confirmPasswordError) setConfirmPasswordError(null);
                }}
                aria-invalid={Boolean(confirmPasswordError) || undefined}
                aria-describedby={confirmPasswordError ? 'reset-confirm-password-error' : undefined}
                disabled={isBusy}
                className="mech-auth-input min-h-[var(--control-h-lg)] ps-3.5 pe-10 text-start lg:min-h-[var(--control-h-xl)]"
              />
            </div>
          </AuthField>

          <div className="pt-1">
            <Button
              type="submit"
              loading={isBusy}
              className="min-h-[var(--control-h-lg)] w-full lg:min-h-[var(--control-h-xl)]"
            >
              שמירת סיסמה וכניסה
            </Button>
            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => void handleBackToSignIn()}
                disabled={isBusy}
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
