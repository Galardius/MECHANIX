import {Link} from '@tanstack/react-router';
import {ArrowRight} from 'lucide-react';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {AppearanceControls} from './AppearanceControls';
import {UI_PREFS_STORAGE_KEY} from '@/app/providers/ThemeProvider';

export function AppearanceSettingsPage() {
  return (
    <PageContainer maxWidth="settings">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ms-2 text-muted-foreground">
          <Link to="/settings">
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            <span>חזרה להגדרות</span>
          </Link>
        </Button>
      </div>

      <PageHeader
        title="מראה ותצוגה"
        description="שינוי ערכת הצבעים והתצוגה מתעדכן מיד בכל הממשק ונשמר בנפרד מנתוני התחזוקה."
      />

      <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>העדפות תצוגה</CardTitle>
            <CardDescription>
              נשמר תחת מפתח ייעודי <TechCode>{UI_PREFS_STORAGE_KEY}</TechCode> לפי המשתמש הפעיל.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AppearanceControls />
          </CardContent>
        </Card>

        {/* Live Preview Card */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>תצוגה מקדימה חיה</CardTitle>
              <CardDescription>
                צבעי סטטוס ותדירות שומרים על משמעותם בכל ערכת צבעים.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm">פעולה ראשית</Button>
                  <Button variant="secondary" size="sm">
                    פעולה משנית
                  </Button>
                  <Button variant="destructive" size="sm">
                    השבתה
                  </Button>
                </div>
                <Input placeholder="שדה קלט לתצוגה מקדימה..." aria-label="שדה קלט לתצוגה מקדימה" />
              </div>

              <div className="space-y-2 rounded-[var(--radius-dropdown)] border border-border bg-secondary/35 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">אוטוקלב חדר ניתוח (85 ליטר)</span>
                  <TechCode className="text-[length:var(--fs-badge)] text-[var(--interactive-fg)]">BZ-EQ-002</TechCode>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <EquipmentStatusBadge status="active" />
                  <EquipmentStatusBadge status="maintenance" />
                  <EquipmentStatusBadge status="down" />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <FrequencyBadge frequency="monthly" />
                  <FrequencyBadge frequency="quarterly" />
                  <FrequencyBadge frequency="annual" />
                  <ExternalVendorBadge />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
