import {Link} from '@tanstack/react-router';
import {ArrowLeft, Palette, Shield, SlidersHorizontal} from 'lucide-react';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';

export function SettingsPage() {
  return (
    <PageContainer maxWidth="settings">
      <PageHeader
        title="הגדרות"
        description="העדפות תצוגה אישיות ותכנון הגדרות מערכת לשלבים הבאים."
      />

      <div className="grid grid-cols-1 gap-[var(--card-gap)] md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-nav)] border border-border bg-secondary text-[var(--interactive-fg)]">
                <Palette className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <CardTitle>מראה ותצוגה</CardTitle>
                <CardDescription>
                  בחירת מצב תצוגה, 4 ערכות צבעים, צפיפות ממשק, גודל טקסט והפחתת תנועה.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex justify-end">
            <Button asChild>
              <Link to="/settings/appearance">
                <span>פתיחת הגדרות מראה</span>
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-nav)] border border-border bg-secondary text-muted-foreground">
                  <Shield className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <CardTitle>משתמשים, הרשאות וגיבויים</CardTitle>
                  <CardDescription>
                    ניהול חשבונות, יומן פעילות וגיבויים יופעלו בשלב שרת הייצור (שלב 3).
                  </CardDescription>
                </div>
              </div>
              <Badge variant="neutral">בשלב הבא</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
              <SlidersHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>רק מנהל מערכת (admin) יוכל ליצור חשבונות ולנהל נתוני בסיס.</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
