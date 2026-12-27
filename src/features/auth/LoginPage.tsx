import * as React from 'react';
import {useNavigate} from '@tanstack/react-router';
import {APP_BRAND_NAME, APP_DESCRIPTION_HE} from '@shared/constants/labels';
import {Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {FormField} from '@/components/forms/FormLayout';
import {Alert} from '@/components/ui/alert';

export function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = React.useState('demo.tech');
  const [password, setPassword] = React.useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void navigate({to: '/'});
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[420px]">
        <CardHeader className="space-y-1.5 pb-4 text-center">
          <div className="mech-code text-xl font-bold tracking-[0.08em] text-foreground">
            {APP_BRAND_NAME}
          </div>
          <CardTitle className="text-base font-medium text-muted-foreground">
            {APP_DESCRIPTION_HE}
          </CardTitle>
          <CardDescription>תצוגת מסך התחברות לשלב האבטיפוס</CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <Alert variant="info" title="מצב הדגמה מקומי">
              אימות אמיתי מבוסס שרת ומושבים מאובטחים יוטמע בשלב הבא. אין להזין סיסמאות אמת.
            </Alert>

            <FormField label="שם משתמש" htmlFor="login-username">
              <Input
                id="login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mech-code"
                autoComplete="username"
              />
            </FormField>

            <FormField label="סיסמה" htmlFor="login-password">
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </FormField>
          </CardContent>

          <CardFooter className="justify-between">
            <Button type="submit" className="w-full">
              כניסה לתצוגת ההדגמה
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
