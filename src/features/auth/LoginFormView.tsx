import * as React from 'react';
import {Eye, EyeOff} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {FormField} from '@/components/forms/FormLayout';
import {ICON_STROKE_WIDTH} from '@/components/navigation/navIcons';
import {AuthCenteredLayout} from './AuthStatusScreen';
import {loginCredentialsSchema, type LoginCredentialsFormValues} from './loginValidation';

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
 * Official MECHANIX login screen view (single restrained card, native Hebrew RTL).
 * Shared between Clerk live authentication and Demo preview without duplicating layout.
 * Contains zero public registration, social logins, illustrations, or version numbers.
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
      <Card>
        <CardHeader className="items-center space-y-3 pb-4 text-center">
          <div className="mech-wordmark text-foreground">{APP_BRAND_NAME}</div>
          <h1 className="mech-section-title text-foreground">כניסה למערכת</h1>
        </CardHeader>

        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {notice ? (
              <Alert variant="info">{notice}</Alert>
            ) : null}

            {serverError ? (
              <Alert variant="error">{serverError}</Alert>
            ) : null}

            <FormField
              label="כתובת דוא״ל"
              htmlFor="login-email"
              error={fieldErrors.email}
              errorId={emailErrorId}
            >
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
                className="text-start"
              />
            </FormField>

            <FormField
              label="סיסמה"
              htmlFor="login-password"
              error={fieldErrors.password}
              errorId={passwordErrorId}
            >
              <div className="relative" dir="ltr">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => handlePasswordChange(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password) || undefined}
                  aria-describedby={fieldErrors.password ? passwordErrorId : undefined}
                  disabled={isSubmitting}
                  className="pe-12 text-start"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'הסתרת סיסמה' : 'הצגת סיסמה'}
                  aria-pressed={showPassword}
                  disabled={isSubmitting}
                  className="absolute inset-y-0 end-0 h-full min-h-0 min-w-[var(--control-h-md)] text-muted-foreground hover:bg-transparent hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff
                      className="h-[var(--icon-btn)] w-[var(--icon-btn)]"
                      strokeWidth={ICON_STROKE_WIDTH}
                      aria-hidden="true"
                    />
                  ) : (
                    <Eye
                      className="h-[var(--icon-btn)] w-[var(--icon-btn)]"
                      strokeWidth={ICON_STROKE_WIDTH}
                      aria-hidden="true"
                    />
                  )}
                </Button>
              </div>
            </FormField>

            <div className="space-y-3 pt-1">
              <Button type="submit" loading={isSubmitting} className="w-full">
                כניסה
              </Button>

              {onForgotPassword ? (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={onForgotPassword}
                    disabled={isSubmitting}
                    className="h-auto px-2 py-1 text-[length:var(--fs-secondary)]"
                  >
                    שכחת סיסמה?
                  </Button>
                </div>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>
    </AuthCenteredLayout>
  );
}
