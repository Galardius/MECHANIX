import * as React from 'react';
import {Link} from '@tanstack/react-router';
import {
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  ClipboardCheck,
  FileText,
  FolderTree,
  Palette,
  Shield,
  Users,
} from 'lucide-react';
import {ROLE_LABELS} from '@shared/constants/labels';
import {hasPermission} from '@shared/domain/permissions';
import {clampCertificateAlertDays} from '@shared/domain/vendorCertificates';
import type {NotificationPreferences} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useContactsPreview,
  useDemoInspectionTemplates,
  useCatalogActor,
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
  useManagedCategories,
  useManagedLocations,
  useNotificationPreferences,
  useTechnicalDocuments,
  useVendorCertificates,
} from '@/hooks/useMechanixData';
import {getMechanixDataService, resolveDataProviderMode} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {TechCode} from '@/components/common/StatusIndicators';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {PWAInstallButton} from '@/components/pwa/PWAInstallButton';
import {DataImportSection} from './DataImportSection';
import {BackupRestoreSection} from './BackupRestoreSection';

export function SettingsPage() {
  const {activeUserId} = useTheme();
  const {currentUser, canManage, remote} = useCatalogActor(activeUserId);
  const invalidateAll = useInvalidateDemoOperationalData();

  const {data: locations = []} = useManagedLocations();
  const {data: categories = []} = useManagedCategories();
  const {data: templates = []} = useDemoInspectionTemplates({includeArchived: false});
  const {data: schedules = []} = useMaintenanceSchedules({includeArchived: false});
  const {data: contacts = []} = useContactsPreview({includeArchived: false});
  const {data: documents = []} = useTechnicalDocuments({includeArchived: false});
  const {data: certData} = useVendorCertificates({includeArchived: false});
  const {data: notificationPrefs} = useNotificationPreferences();

  const isAdmin = canManage && currentUser
    ? hasPermission(currentUser.role, 'manage_users_and_base_data')
    : false;
  const canConfigureAlerts = !remote && currentUser
    ? hasPermission(currentUser.role, 'approve_corrective_closure')
    : false;

  const [alertDaysOverride, setAlertDaysOverride] = React.useState<string | null>(null);
  const [prefsOverride, setPrefsOverride] = React.useState<NotificationPreferences | null>(null);
  const [settingsFeedback, setSettingsFeedback] = React.useState<string | null>(null);
  const [isSavingPrefs, setIsSavingPrefs] = React.useState(false);

  const defaultPrefs: NotificationPreferences = notificationPrefs ?? {
    overdueMaintenanceAlerts: true,
    inspectionDeficiencyAlerts: true,
    certificateExpiryAlerts: true,
    returnToServiceNotifications: true,
  };
  const alertDaysInput =
    alertDaysOverride ?? String(certData?.alertWindowDays ?? 45);
  const prefsDraft = prefsOverride ?? defaultPrefs;

  const handleSavePreferences = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentUser) return;
    setIsSavingPrefs(true);
    setSettingsFeedback(null);
    try {
      const clampedDays = clampCertificateAlertDays(Number(alertDaysInput));
      await getMechanixDataService().setCertificateAlertDays(clampedDays);
      setAlertDaysOverride(null);

      if (resolveDataProviderMode() === 'api') {
        setSettingsFeedback(
          `חלון תזכורת אישורי ספקים (${clampedDays} ימים) נשמר. העדפות ההתראות טרם חוברו לשרת במצב המחובר — ההעדפות לא נשמרו.`,
        );
        return;
      }

      const res = await getMechanixDataService().updateNotificationPreferences(currentUser, prefsDraft);
      if (!res.ok) {
        setSettingsFeedback(res.error);
        return;
      }
      setPrefsOverride(null);
      invalidateAll(['settings', 'contacts', 'dashboard']);
      setSettingsFeedback(
        `העדפות ההתראות וחלון תזכורת אישורי ספקים (${clampedDays} ימים) נשמרו וסונכרנו לכל המודולים.`,
      );
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const managementShortcuts = [
    {
      title: 'מחלקות ומיקומים',
      description: 'ניהול מבנים, קומות, מחלקות וחדרים במסך הציוד.',
      countLabel: `${locations.filter((l) => !l.isArchived).length} מיקומים פעילים`,
      to: '/equipment',
      search: {tab: 'locations'},
      icon: Building2,
      minAccessNote: 'ניהול בסיס: Admin',
    },
    {
      title: 'קטגוריות ומשפחות ציוד',
      description: 'ניהול קטגוריות ציוד ומשפחות ברירת מחדל.',
      countLabel: `${categories.filter((c) => !c.isArchived).length} קטגוריות פעילות`,
      to: '/equipment',
      search: {tab: 'families'},
      icon: FolderTree,
      minAccessNote: 'ניהול בסיס: Admin',
    },
    {
      title: 'תבניות ביקורת',
      description: 'עריכת סעיפי חובה, סעיפים קריטיים ודרישות נימוק NA.',
      countLabel: `${templates.length} תבניות פעילות`,
      to: '/inspections',
      search: {tab: 'templates'},
      icon: ClipboardCheck,
      minAccessNote: 'עריכה: מנהל / Admin',
    },
    {
      title: 'תוכנית ותזמוני תחזוקה',
      description: 'מדיניות תזמון קבועה/צפה, תדירויות ושיוך גורם חוץ.',
      countLabel: `${schedules.length} תזמונים פעילים`,
      to: '/maintenance',
      search: undefined,
      icon: Calendar,
      minAccessNote: 'ניהול: מנהל / Admin',
    },
    {
      title: 'ספקים, אנשי קשר ואישורים',
      description: 'ניהול ספקי שירות, הסכמים, אנשי קשר ואימות אישורי ספק.',
      countLabel: `${contacts.length} אנשי קשר · ${certData?.items.length ?? 0} אישורים`,
      to: '/contacts',
      search: undefined,
      icon: Users,
      minAccessNote: 'אימות אישורים: מנהל / Admin',
    },
    {
      title: 'מאגר מסמכים טכניים',
      description: 'מהדורות ושיוך מסמכים טכניים לציוד ולספקים.',
      countLabel: `${documents.length} מסמכים פעילים`,
      to: '/documents',
      search: undefined,
      icon: FileText,
      minAccessNote: 'ארכוב: מנהל / Admin',
    },
  ] as const;

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="הגדרות וניהול מערכת"
        description="ניהול העדפות מערכת, התראות, נתוני בסיס וגיבויים."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton variant="secondary" size="sm" />
            {currentUser ? (
              <Badge variant={isAdmin ? 'info' : 'neutral'}>
                תפקיד פעיל: {ROLE_LABELS[currentUser.role]}
              </Badge>
            ) : null}
          </div>
        }
      />

      {/* Row 1: Appearance + Notification & Certificate Reminder Preferences */}
      <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-nav)] border border-border bg-secondary text-[var(--interactive-fg)]">
                <Palette className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <CardTitle>מראה ותצוגה</CardTitle>
                <CardDescription>
                  מצב תצוגה, 4 ערכות צבעים, צפיפות ממשק, גודל טקסט והפחתת תנועה.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex justify-end">
            <Button asChild size="sm">
              <Link to="/settings/appearance">
                <span>פתיחת הגדרות מראה</span>
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="border-b border-border pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-nav)] border border-border bg-secondary text-[var(--interactive-fg)]">
                  <Bell className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <CardTitle>העדפות התראות ותזכורות אישורי ספקים</CardTitle>
                  <CardDescription>
                    הגדרת חלון התראת פקיעה (1–365 ימים, ברירת מחדל 45) וסינון התראות תפעוליות.
                  </CardDescription>
                </div>
              </div>
              {!canConfigureAlerts ? (
                <Badge variant="neutral">צפייה בלבד ({currentUser ? ROLE_LABELS[currentUser.role] : ''})</Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <form onSubmit={(e) => void handleSavePreferences(e)} className="space-y-4">
              {settingsFeedback ? (
                <output
                  className="block rounded-[var(--radius-nav)] border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-3 py-2 text-[length:var(--fs-secondary)] text-[var(--status-info-fg)]"
                >
                  {settingsFeedback}
                </output>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="settings-cert-alert-days"
                    className="block text-[length:var(--fs-badge)] font-medium"
                  >
                    חלון התראת פקיעת אישורי ספקים (ימים)
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="settings-cert-alert-days"
                      type="number"
                      min={1}
                      max={365}
                      value={alertDaysInput}
                      disabled={!canConfigureAlerts}
                      onChange={(e) => setAlertDaysOverride(e.target.value)}
                      className="w-[120px]"
                    />
                    <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                      טווח מותר: <TechCode>1–365</TechCode> ימים
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[length:var(--fs-badge)] font-medium">
                    קטגוריות התראות פעילות בממשק
                  </div>
                  <div className="space-y-1.5 text-[length:var(--fs-secondary)]">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canConfigureAlerts}
                        checked={prefsDraft.overdueMaintenanceAlerts}
                        onChange={(e) =>
                          setPrefsOverride({
                            ...prefsDraft,
                            overdueMaintenanceAlerts: e.target.checked,
                          })
                        }
                      />
                      <span>התראות תחזוקה מונעת באיחור</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canConfigureAlerts}
                        checked={prefsDraft.inspectionDeficiencyAlerts}
                        onChange={(e) =>
                          setPrefsOverride({
                            ...prefsDraft,
                            inspectionDeficiencyAlerts: e.target.checked,
                          })
                        }
                      />
                      <span>התראות ביקורות עם ליקויים ופעולות מתקנות</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canConfigureAlerts}
                        checked={prefsDraft.certificateExpiryAlerts}
                        onChange={(e) =>
                          setPrefsOverride({
                            ...prefsDraft,
                            certificateExpiryAlerts: e.target.checked,
                          })
                        }
                      />
                      <span>התראות פקיעת אישורי ספקים</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canConfigureAlerts}
                        checked={prefsDraft.returnToServiceNotifications}
                        onChange={(e) =>
                          setPrefsOverride({
                            ...prefsDraft,
                            returnToServiceNotifications: e.target.checked,
                          })
                        }
                      />
                      <span>עדכוני החזרה לשירות ואישור סגירה</span>
                    </label>
                  </div>
                </div>
              </div>

              {canConfigureAlerts ? (
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={isSavingPrefs}>
                    {isSavingPrefs ? 'שומר…' : 'שמירת העדפות התראות'}
                  </Button>
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Unified Administration Hub (Reusing Existing Management Screens — Zero Duplicate CRUD) */}
      <Card>
        <CardHeader className="border-b border-border pb-3">
          <CardTitle>ניהול נתוני בסיס ומודולים תפעוליים</CardTitle>
          <CardDescription>
            גישה ישירה למסכי ניהול הנתונים בהתאם להרשאות התפקיד.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 pt-4 md:grid-cols-2 lg:grid-cols-3">
          {managementShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-3.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-foreground">
                      <Icon className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                      <span>{item.title}</span>
                    </div>
                  </div>
                  <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                    {item.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  <div className="space-y-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                    <div className="font-medium text-foreground">{item.countLabel}</div>
                    <div>{item.minAccessNote}</div>
                  </div>
                  <Button asChild variant="secondary" size="sm">
                    <Link to={item.to} search={item.search}>
                      <span>פתיחה</span>
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Row 3: Admin-Only Data Portability (Controlled Import & Local Demo Backup/Restore) */}
      {isAdmin && currentUser ? (
        <div className="space-y-4">
          <DataImportSection currentUser={currentUser} />
          {!remote && <BackupRestoreSection currentUser={currentUser} />}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-nav)] border border-border bg-secondary text-muted-foreground">
                <Shield className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <CardTitle>ייבוא נתונים וגיבוי מקומי — הרשאת מנהל מערכת נדרשת</CardTitle>
                <CardDescription>
                  ייבוא CSV מבוקר וגיבוי ושחזור נתונים זמינים למנהל מערכת בלבד.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="text-[length:var(--fs-secondary)] text-muted-foreground">
            ניהול זהויות ואימות משתמשים מנוהל במערכת הארגונית.
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
