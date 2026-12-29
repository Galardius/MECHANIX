import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileUp,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  type BackupRestorePreview,
  type DemoBackupEntityCounts,
  type DemoBackupEnvelope,
} from '@shared/domain/demoBackup';
import {formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import type {DemoUser} from '@shared/types/domain';
import {
  useContactsPreview,
  useCorrectiveActions,
  useDemoInspectionTemplates,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useKnowledgeEntries,
  useMaintenanceSchedules,
  useManagedCategories,
  useManagedLocations,
  useOperationalAlerts,
  useReturnToServiceLog,
  useSignedInspections,
  useTechnicalDocuments,
  useVendorCertificates,
} from '@/hooks/useDemoData';
import {getMechanixDataService} from '@/services/providerFactory';
import {TechCode} from '@/components/common/StatusIndicators';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ENTITY_COUNT_ROWS: readonly {
  readonly key: keyof DemoBackupEntityCounts;
  readonly labelHe: string;
}[] = [
  {key: 'equipment', labelHe: 'רשומות ציוד'},
  {key: 'physicalUnits', labelHe: 'יחידות פיזיות'},
  {key: 'locations', labelHe: 'מחלקות ומיקומים'},
  {key: 'categories', labelHe: 'קטגוריות ציוד'},
  {key: 'maintenanceSchedules', labelHe: 'תזמוני תחזוקה'},
  {key: 'inspectionTemplates', labelHe: 'תבניות ביקורת'},
  {key: 'signedInspections', labelHe: 'ביקורות חתומות'},
  {key: 'correctiveActions', labelHe: 'פעולות מתקנות'},
  {key: 'returnToServiceLog', labelHe: 'תיעוד החזרות לשירות'},
  {key: 'alerts', labelHe: 'התראות תפעוליות'},
  {key: 'knowledgeEntries', labelHe: 'רשומות מאגר ידע'},
  {key: 'contacts', labelHe: 'ספקים ואנשי קשר'},
  {key: 'vendorCertificates', labelHe: 'אישורי ספקים'},
  {key: 'technicalDocuments', labelHe: 'מסמכים טכניים'},
];

function downloadJsonEnvelope(envelope: DemoBackupEnvelope, filename: string): void {
  const json = JSON.stringify(envelope, null, 2);
  const blob = new Blob([json], {type: 'application/json;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function BackupRestoreSection({currentUser}: {readonly currentUser: DemoUser}) {
  const invalidateAll = useInvalidateDemoOperationalData();

  const {data: equipment = []} = useEquipmentList();
  const {data: locations = []} = useManagedLocations();
  const {data: categories = []} = useManagedCategories();
  const {data: schedules = []} = useMaintenanceSchedules({includeArchived: true});
  const {data: templates = []} = useDemoInspectionTemplates({includeArchived: true});
  const {data: signedInspections = []} = useSignedInspections();
  const {data: correctiveActions = []} = useCorrectiveActions();
  const {data: rtsLog = []} = useReturnToServiceLog();
  const {data: alerts = []} = useOperationalAlerts();
  const {data: knowledgeEntries = []} = useKnowledgeEntries({includeArchived: true});
  const {data: contacts = []} = useContactsPreview({includeArchived: true});
  const {data: certData} = useVendorCertificates({includeArchived: true});
  const {data: technicalDocuments = []} = useTechnicalDocuments({includeArchived: true});

  const currentCounts: DemoBackupEntityCounts = React.useMemo(
    () => ({
      equipment: equipment.length,
      physicalUnits: equipment.reduce((sum, eq) => sum + eq.quantity, 0),
      locations: locations.length,
      categories: categories.length,
      maintenanceSchedules: schedules.length,
      inspectionTemplates: templates.length,
      signedInspections: signedInspections.length,
      correctiveActions: correctiveActions.length,
      returnToServiceLog: rtsLog.length,
      alerts: alerts.length,
      knowledgeEntries: knowledgeEntries.length,
      contacts: contacts.length,
      vendorCertificates: certData?.items.length ?? 0,
      technicalDocuments: technicalDocuments.length,
    }),
    [
      equipment,
      locations,
      categories,
      schedules,
      templates,
      signedInspections,
      correctiveActions,
      rtsLog,
      alerts,
      knowledgeEntries,
      contacts,
      certData,
      technicalDocuments,
    ],
  );

  const [rawBackupJson, setRawBackupJson] = React.useState<string | null>(null);
  const [loadedFileName, setLoadedFileName] = React.useState<string | null>(null);
  const [restorePreview, setRestorePreview] = React.useState<BackupRestorePreview | null>(null);
  const [restoreConfirmed, setRestoreConfirmed] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    readonly tone: 'success' | 'error';
    readonly text: string;
  } | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = React.useState(false);

  const handleExportBackup = async () => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await getMechanixDataService().exportDemoBackup(currentUser);
      if (!res.ok) {
        setFeedback({tone: 'error', text: res.error});
        return;
      }
      downloadJsonEnvelope(res.data, `mechanix-demo-backup-${getTodayIso()}.json`);
      setFeedback({
        tone: 'success',
        text: `גיבוי הדגמה מקומי יוצא בהצלחה (חתימת שלמות: ${res.data.integrityChecksum.slice(0, 8)}…, ללא סודות או טוקנים).`,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSelectBackupFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setFeedback(null);
    setRestoreConfirmed(false);
    setLoadedFileName(file.name);

    const text = await file.text();
    setRawBackupJson(text);

    const previewRes = await getMechanixDataService().previewDemoBackupRestore(currentUser, text);
    if (!previewRes.ok) {
      setRestorePreview(null);
      setFeedback({tone: 'error', text: previewRes.error});
      return;
    }
    setRestorePreview(previewRes.data);
  };

  const handleConfirmRestore = async () => {
    if (!rawBackupJson || !restorePreview?.ok || !restoreConfirmed) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await getMechanixDataService().restoreDemoBackupAtomic(currentUser, rawBackupJson);
      if (!res.ok) {
        setFeedback({tone: 'error', text: res.error});
        return;
      }
      // Download safety snapshot of previous state automatically
      downloadJsonEnvelope(
        res.data.preRestoreBackup,
        `mechanix-demo-pre-restore-safety-${getTodayIso()}.json`,
      );
      invalidateAll();
      setRawBackupJson(null);
      setLoadedFileName(null);
      setRestorePreview(null);
      setRestoreConfirmed(false);
      setFeedback({
        tone: 'success',
        text: 'השחזור האטומי הושלם בהצלחה. הורד אוטומטית קובץ גיבוי בטיחות של המצב הקודם לפני ההחלפה.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmResetDemo = async () => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await getMechanixDataService().resetDemoDataAuthorized(currentUser);
      if (!res.ok) {
        setFeedback({tone: 'error', text: res.error});
        return;
      }
      downloadJsonEnvelope(
        res.data.preResetBackup,
        `mechanix-demo-pre-reset-safety-${getTodayIso()}.json`,
      );
      invalidateAll();
      setResetDialogOpen(false);
      setFeedback({
        tone: 'success',
        text: 'נתוני ההדגמה אופסו לברירת המחדל לאחר יצירת והורדת גיבוי בטיחות של המצב הקודם.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="border-b border-border pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>גיבוי ושחזור מקומי של נתוני הדגמה (Admin בלבד)</CardTitle>
            <CardDescription>
              ייצוא JSON מאומת עם בדיקת שלמות, תצוגת השוואת רשומות, גיבוי בטיחות אוטומטי לפני החלפה ותאימות לאחור ל־Batch 1 ו־Batch 2.
            </CardDescription>
          </div>
          <Badge variant="info">גיבוי הדגמה מקומי בלבד</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Explicit Demo vs Production distinction */}
        <div className="rounded-[var(--radius-nav)] border border-[var(--status-info-border)] bg-[var(--status-info-bg)] p-3 text-[length:var(--fs-badge)] text-[var(--status-info-fg)] space-y-1">
          <div className="font-semibold">הבחנה בין גיבוי הדגמה מקומי לגיבוי ייצור:</div>
          <p>
            פעולות אלה מגבות ומשחזרות את אחסון ההדגמה המקומי בדפדפן בלבד ואינן מחליפות גיבויי מסד נתונים בשרת הייצור (Cloudflare D1 / R2). הקובץ אינו כולל סיסמאות, מפתחות API, אסימוני אימות או סודות.
          </p>
        </div>

        {/* Actions row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleExportBackup()}
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>ייצוא גיבוי JSON מקומי</span>
            </Button>

            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-btn)] border border-border bg-secondary px-3 text-[length:var(--fs-secondary)] font-medium text-foreground transition-colors hover:bg-secondary/80">
              <FileUp className="h-4 w-4" strokeWidth={1.75} />
              <span>טעינת קובץ גיבוי לשחזור</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => void handleSelectBackupFile(e)}
              />
            </label>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => setResetDialogOpen(true)}
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            <span>איפוס נתוני הדגמה</span>
          </Button>
        </div>

        {feedback ? (
          feedback.tone === 'error' ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-nav)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-3 text-[length:var(--fs-secondary)] text-[var(--status-error-fg)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{feedback.text}</span>
            </div>
          ) : (
            <output className="flex items-start gap-2 rounded-[var(--radius-nav)] border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-3 text-[length:var(--fs-secondary)] text-[var(--status-success-fg)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{feedback.text}</span>
            </output>
          )
        ) : null}

        {/* Restore Preview */}
        {restorePreview ? (
          <div className="space-y-3 rounded-[var(--radius-nav)] border border-border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-semibold text-[length:var(--fs-secondary)]">
                  תצוגה מקדימה לשחזור: {loadedFileName}
                </div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                  {restorePreview.detectedVersionLabel}
                  {restorePreview.exportedAtIso
                    ? ` · יוצא בתאריך ${formatDisplayDate(restorePreview.exportedAtIso.slice(0, 10))}`
                    : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={restorePreview.ok ? 'success' : 'error'}>
                  {restorePreview.ok ? 'תקין לשחזור' : 'נחסם — שגיאות תקינות'}
                </Badge>
                {restorePreview.checksumVerified === true ? (
                  <Badge variant="success">חתימת שלמות אומתה</Badge>
                ) : restorePreview.checksumVerified === false ? (
                  <Badge variant="error">חתימת שלמות נכשלה</Badge>
                ) : null}
              </div>
            </div>

            {restorePreview.errors.length > 0 ? (
              <div
                role="alert"
                className="rounded-[var(--radius-nav)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-3 text-[length:var(--fs-badge)] text-[var(--status-error-fg)] space-y-1"
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                  <span>שגיאות החוסמות שחזור:</span>
                </div>
                <ul className="list-disc ps-5 space-y-0.5">
                  {restorePreview.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {restorePreview.warnings.length > 0 ? (
              <div className="rounded-[var(--radius-nav)] border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] p-2.5 text-[length:var(--fs-badge)] text-[var(--status-warning-fg)]">
                <ul className="list-disc ps-5 space-y-0.5">
                  {restorePreview.warnings.map((warn, idx) => (
                    <li key={idx}>{warn}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Entity Counts Comparison Table */}
            {restorePreview.incomingCounts ? (
              <div className="overflow-x-auto rounded-[var(--radius-nav)] border border-border">
                <table className="w-full border-collapse text-start text-[length:var(--fs-badge)]">
                  <thead className="border-b border-border bg-secondary/50 text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-start font-semibold">
                        ישות
                      </th>
                      <th scope="col" className="px-3 py-2 text-start font-semibold">
                        מצב נוכחי
                      </th>
                      <th scope="col" className="px-3 py-2 text-start font-semibold">
                        בקובץ הגיבוי
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {ENTITY_COUNT_ROWS.map((row) => (
                      <tr key={row.key}>
                        <td className="px-3 py-1.5 font-medium text-foreground">{row.labelHe}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">
                          <TechCode>{currentCounts[row.key]}</TechCode>
                        </td>
                        <td className="px-3 py-1.5 font-semibold text-foreground">
                          <TechCode>{restorePreview.incomingCounts?.[row.key] ?? 0}</TechCode>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {restorePreview.ok ? (
              <div className="space-y-3 border-t border-border pt-3">
                <label className="flex cursor-pointer items-start gap-2.5 text-[length:var(--fs-secondary)]">
                  <input
                    type="checkbox"
                    checked={restoreConfirmed}
                    onChange={(e) => setRestoreConfirmed(e.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    אני מאשר/ת החלפה אטומית של נתוני ההדגמה המקומיים בקובץ הגיבוי שנבדק, ומבין/ה
                    כי ייווצר וירד גיבוי בטיחות של המצב הנוכחי לפני ההחלפה.
                  </span>
                </label>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setRawBackupJson(null);
                      setLoadedFileName(null);
                      setRestorePreview(null);
                      setRestoreConfirmed(false);
                    }}
                  >
                    ביטול
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!restoreConfirmed || isBusy}
                    onClick={() => void handleConfirmRestore()}
                  >
                    <DatabaseBackup className="h-4 w-4" strokeWidth={1.75} />
                    <span>{isBusy ? 'משחזר…' : 'גיבוי מצב נוכחי ושחזור אטומי'}</span>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          /* Current local entity inventory summary */
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[length:var(--fs-badge)]">
            <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/30 p-2.5">
              <div className="text-muted-foreground">ציוד (יחידות)</div>
              <div className="mt-0.5 font-semibold text-foreground">
                <TechCode>{currentCounts.equipment}</TechCode> ({currentCounts.physicalUnits})
              </div>
            </div>
            <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/30 p-2.5">
              <div className="text-muted-foreground">תזמונים ותבניות</div>
              <div className="mt-0.5 font-semibold text-foreground">
                <TechCode>{currentCounts.maintenanceSchedules}</TechCode> /{' '}
                <TechCode>{currentCounts.inspectionTemplates}</TechCode>
              </div>
            </div>
            <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/30 p-2.5">
              <div className="text-muted-foreground">ביקורות ופעולות</div>
              <div className="mt-0.5 font-semibold text-foreground">
                <TechCode>{currentCounts.signedInspections}</TechCode> /{' '}
                <TechCode>{currentCounts.correctiveActions}</TechCode>
              </div>
            </div>
            <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/30 p-2.5">
              <div className="text-muted-foreground">מסמכים ואישורים</div>
              <div className="mt-0.5 font-semibold text-foreground">
                <TechCode>{currentCounts.technicalDocuments}</TechCode> /{' '}
                <TechCode>{currentCounts.vendorCertificates}</TechCode>
              </div>
            </div>
          </div>
        )}
      </CardContent>

      {/* Explicit Reset Demo Data Confirmation Dialog */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>איפוס נתוני הדגמה לברירת מחדל</DialogTitle>
            <DialogDescription>
              פעולה זו תחזיר את כל רשומות ההדגמה המקומיות למצב הפתיחה המאושר. לפני האיפוס יורד קובץ גיבוי בטיחות אוטומטי של המצב הנוכחי.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setResetDialogOpen(false)}
            >
              ביטול
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleConfirmResetDemo()}
            >
              {isBusy ? 'מאפס…' : 'גיבוי ואיפוס נתוני הדגמה'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
