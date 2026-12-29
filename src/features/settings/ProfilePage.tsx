import {Link} from '@tanstack/react-router';
import {LogOut, Palette, ShieldCheck, User} from 'lucide-react';
import {ROLE_LABELS} from '@shared/constants/labels';
import {useTheme} from '@/app/providers/ThemeProvider';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {useDemoUsers} from '@/hooks/useDemoData';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {TechCode} from '@/components/common/StatusIndicators';
import {cn} from '@/lib/utils';

export function ProfilePage() {
  const {activeUserId, setActiveUserId} = useTheme();
  const auth = useAppAuth();
  const isAuthenticatedClerk = auth.mode === 'clerk' && auth.principal !== null;
  const {data: users = []} = useDemoUsers(!isAuthenticatedClerk && auth.mode === 'demo');
  const activeUser = isAuthenticatedClerk
    ? null
    : users.find((u) => u.userId === activeUserId) ?? users[0];

  const displayedProfile = isAuthenticatedClerk
    ? {
        fullName: auth.principal.fullName,
        username: auth.principal.username,
        role: auth.principal.role,
        unit: auth.principal.unitName,
        email: auth.principal.email ?? '—',
        phone: auth.principal.phone ?? '—',
      }
    : activeUser;

  return (
    <PageContainer maxWidth="profile">
      <PageHeader
        title="פרופיל אישי"
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/settings/appearance">
                <Palette className="h-4 w-4" strokeWidth={1.75} />
                <span>העדפות תצוגה</span>
              </Link>
            </Button>
            {isAuthenticatedClerk ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={auth.isLoggingOut}
                onClick={() => void auth.logout()}
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
                <span>יציאה מהמערכת</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {displayedProfile ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary text-[var(--interactive-fg)]">
                <User className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <CardTitle>{displayedProfile.fullName}</CardTitle>
                <CardDescription>
                  {ROLE_LABELS[displayedProfile.role]} · {displayedProfile.unit}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">שם משתמש</dt>
                <dd className="mt-0.5 font-medium">
                  <TechCode>{displayedProfile.username}</TechCode>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">תפקיד</dt>
                <dd className="mt-0.5">
                  <Badge variant="info">{ROLE_LABELS[displayedProfile.role]}</Badge>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">דוא״ל</dt>
                <dd className="mt-0.5 font-medium">
                  <TechCode>{displayedProfile.email}</TechCode>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">טלפון</dt>
                <dd className="mt-0.5 font-medium">
                  <TechCode>{displayedProfile.phone}</TechCode>
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : null}

      {!isAuthenticatedClerk ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[var(--interactive-fg)]" strokeWidth={1.75} />
              <CardTitle>החלפת פרופיל הדגמה (הפרדת העדפות לפי משתמש)</CardTitle>
            </div>
            <CardDescription>
              מאפשר לבדוק שמירת העדפות תצוגה נפרדות לכל פרופיל הדגמה.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Alert variant="info" title="מצב הדגמה בלבד">
              בחירת פרופיל מקומית אינה אימות זהות. אימות אמיתי יוטמע בשלב שרת הייצור.
            </Alert>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {users.map((user) => {
                const selected = user.userId === activeUserId;
                return (
                  <button
                    key={user.userId}
                    type="button"
                    onClick={() => setActiveUserId(user.userId)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-[var(--radius-dropdown)] border p-3 text-start transition-colors cursor-pointer',
                      selected
                        ? 'border-primary bg-accent/55'
                        : 'border-border bg-card hover:bg-secondary/60',
                    )}
                  >
                    <div>
                      <div className="font-medium text-foreground">{user.fullName}</div>
                      <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                        {ROLE_LABELS[user.role]}
                      </div>
                    </div>
                    {selected ? <Badge variant="info">פעיל</Badge> : null}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </PageContainer>
  );
}
