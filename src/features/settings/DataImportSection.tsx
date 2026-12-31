import {buildCsvContent} from '@shared/domain/spreadsheetExport';
import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {IMPORT_ENTITY_LABELS} from '@shared/constants/labels';
import {
  buildImportTemplateCsv,
  IMPORT_FIELD_SPECS,
  inferColumnMapping,
  parseCsvText,
  validateImportRows,
  type ImportEntityType,
  type ImportValidationPreview,
} from '@shared/domain/dataImport';
import {getTodayIso} from '@shared/domain/clock';
import type {DemoUser} from '@shared/types/domain';
import {
  useContactsPreview,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
  useManagedCategories,
  useManagedLocations,
  type OperationalQueryDomain,
} from '@/hooks/useMechanixData';
import {getMechanixDataService} from '@/services/providerFactory';
import {TechCode} from '@/components/common/StatusIndicators';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';

const ALL_IMPORT_ENTITIES: readonly ImportEntityType[] = [
  'equipment',
  'departments',
  'locations',
  'categories',
  'maintenance_schedules',
  'contacts',
];

const IMPORT_INVALIDATION_DOMAINS: Record<ImportEntityType, readonly OperationalQueryDomain[]> = {
  equipment: ['equipment', 'dashboard', 'search'],
  departments: ['equipment'],
  locations: ['equipment'],
  categories: ['equipment'],
  maintenance_schedules: ['maintenance', 'tasks', 'inspections', 'dashboard'],
  contacts: ['contacts', 'search', 'equipment'],
};

function downloadCsvFile(content: string, filename: string): void {
  const blob = new Blob([content], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function DataImportSection({currentUser}: {readonly currentUser: DemoUser}) {
  const remote = !currentUser.isDemoAccount;
  const invalidateAll = useInvalidateDemoOperationalData();
  const {data: equipment = []} = useEquipmentList();
  const {data: locations = []} = useManagedLocations();
  const {data: categories = []} = useManagedCategories();
  const {data: maintenanceSchedules = []} = useMaintenanceSchedules({includeArchived: true});
  const {data: contacts = []} = useContactsPreview({includeArchived: true});

  const [entity, setEntity] = React.useState<ImportEntityType>('equipment');
  const [rawCsv, setRawCsv] = React.useState('');
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [columnOverrides, setColumnOverrides] = React.useState<Record<string, string | null>>({});
  const [confirmed, setConfirmed] = React.useState(false);
  const [isExecuting, setIsExecuting] = React.useState(false);
  const [importSummary, setImportSummary] = React.useState<{
    readonly entity: ImportEntityType;
    readonly importedCount: number;
    readonly executedAtIso: string;
  } | null>(null);
  const [executionError, setExecutionError] = React.useState<string | null>(null);

  const parsedTable = React.useMemo(() => parseCsvText(rawCsv), [rawCsv]);

  const columnMapping = React.useMemo(() => {
    if (parsedTable.headers.length === 0) return {};
    const inferred = inferColumnMapping(entity, parsedTable.headers);
    const merged: Record<string, string> = {...inferred};
    for (const [key, val] of Object.entries(columnOverrides)) {
      if (val === null) {
        delete merged[key];
      } else if (parsedTable.headers.includes(val)) {
        merged[key] = val;
      }
    }
    return merged;
  }, [entity, parsedTable.headers, columnOverrides]);

  const preview: ImportValidationPreview | null = React.useMemo(() => {
    if (parsedTable.headers.length === 0) return null;
    return validateImportRows(entity, parsedTable, columnMapping, {
      equipment,
      locations,
      categories,
      maintenanceSchedules,
      contacts,
    });
  }, [entity, parsedTable, columnMapping, equipment, locations, categories, maintenanceSchedules, contacts]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setConfirmed(false);
    setColumnOverrides({});
    setFileName(file.name);
    setImportSummary(null);
    setExecutionError(null);
    const text = await file.text();
    setRawCsv(text);
  };

  const handleDownloadTemplate = () => {
    const csv = remote
      ? buildCsvContent(IMPORT_FIELD_SPECS.equipment.map((field) => field.labelHe), [])
      : buildImportTemplateCsv(entity);
    downloadCsvFile(csv, `mechanix-import-template-${entity}-${getTodayIso()}.csv`);
  };

  const handleExecuteImport = async () => {
    if (!preview || !preview.canImport || !confirmed) return;
    setIsExecuting(true);
    setExecutionError(null);
    setImportSummary(null);
    try {
      const res = await getMechanixDataService().executeAtomicImport(currentUser, preview);
      if (!res.ok) {
        setExecutionError(res.error);
        return;
      }
      invalidateAll(IMPORT_INVALIDATION_DOMAINS[res.data.entity]);
      setImportSummary(res.data);
      setRawCsv('');
      setFileName(null);
      setConfirmed(false);
    } catch {
      setExecutionError('לא התקבל אישור שמירה. רעננו את רשימת הציוד לפני ניסיון נוסף.');
    } finally {
      setIsExecuting(false);
    }
  };

  const fieldSpecs = IMPORT_FIELD_SPECS[entity];

  return (
    <Card>
      <CardHeader className="border-b border-border pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>ייבוא נתונים מבוקר (Admin בלבד)</CardTitle>
            <CardDescription>
              ייבוא קובצי CSV בעברית עם מיפוי עמודות, תצוגה מקדימה, זיהוי כפילויות וקשרים חסרים וייבוא אטומי עם ביטול מלא בכשל.
            </CardDescription>
          </div>
          <Badge variant="warning">ללא דריסה שקטה · ללא תזמון אוטומטי</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Reconciliation & safety rules notice */}
        <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/40 p-3 text-[length:var(--fs-badge)] text-muted-foreground space-y-1">
          <div className="font-semibold text-foreground">כללי בטיחות לייבוא נתונים:</div>
          <ul className="list-disc ps-5 space-y-0.5">
            {remote && <li>עד 50 רשומות ציוד בקובץ. קטגוריות ומיקומים חסרים ייווצרו בשמירה.</li>}
            <li>רשומות קיימות לעולם אינן נדרסות בשקט — כל כפילות מזוהה וחוסמת את האצווה.</li>
            <li>ייבוא ציוד חדש אינו יוצר תזמוני תחזוקה אוטומטית (נשמר לא מתוזמן עד להגדרה מפורשת).</li>
            <li>כללי ההתאמה המאושרים (כולל אי־תזמון AC-DN-01 / AC-DN-02) נשמרים במלואם.</li>
          </ul>
        </div>

        {/* Step 1: Entity & Template */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1 min-w-[240px]">
            <label htmlFor="import-entity-select" className="block text-[length:var(--fs-badge)] font-medium">
              סוג ישות לייבוא
            </label>
            <Select
              value={entity}
              onValueChange={(v) => {
                setEntity(v as ImportEntityType);
                setColumnOverrides({});
                setImportSummary(null);
                setExecutionError(null);
                setConfirmed(false);
              }}
            >
              <SelectTrigger id="import-entity-select" aria-label="בחירת ישות לייבוא">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_IMPORT_ENTITIES.filter((item) => !remote || item === 'equipment').map((item) => (
                  <SelectItem key={item} value={item}>
                    {IMPORT_ENTITY_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handleDownloadTemplate}>
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>הורדת תבנית CSV</span>
            </Button>

            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-btn)] border border-border bg-secondary px-3 text-[length:var(--fs-secondary)] font-medium text-foreground transition-colors hover:bg-secondary/80">
              <FileUp className="h-4 w-4" strokeWidth={1.75} />
              <span>טעינת קובץ CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => void handleFileUpload(e)}
              />
            </label>
          </div>
        </div>

        {/* Step 2: Paste or inspect CSV */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[length:var(--fs-badge)]">
            <label htmlFor="import-csv-textarea" className="font-medium">
              תוכן CSV (UTF-8, תומך עברית) {fileName ? `— נטען: ${fileName}` : ''}
            </label>
            {rawCsv ? (
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => {
                  setRawCsv('');
                  setFileName(null);
                  setConfirmed(false);
                }}
              >
                ניקוי
              </button>
            ) : null}
          </div>
          <Textarea
            id="import-csv-textarea"
            rows={5}
            value={rawCsv}
            onChange={(e) => {
              setRawCsv(e.target.value);
              setImportSummary(null);
              setExecutionError(null);
              setConfirmed(false);
            }}
            placeholder="הדביקו כאן תוכן CSV עם שורת כותרות או טענו קובץ CSV מהמחשב…"
          />
        </div>

        {/* Step 3: Column Mapping */}
        {parsedTable.headers.length > 0 ? (
          <div className="space-y-2.5 rounded-[var(--radius-nav)] border border-border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[length:var(--fs-secondary)]">
                מיפוי עמודות ({parsedTable.headers.length} עמודות זוהו · {parsedTable.rows.length}{' '}
                שורות נתונים)
              </div>
              <Badge variant="neutral">{IMPORT_ENTITY_LABELS[entity]}</Badge>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {fieldSpecs.map((spec) => (
                <div key={spec.key} className="space-y-1">
                  <label
                    htmlFor={`map-col-${spec.key}`}
                    className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
                  >
                    {spec.labelHe} {spec.required ? '*' : ''}
                  </label>
                  <Select
                    value={columnMapping[spec.key] ?? '__unmapped__'}
                    onValueChange={(val) => {
                      setColumnOverrides((prev) => ({
                        ...prev,
                        [spec.key]: val === '__unmapped__' ? null : val,
                      }));
                      setConfirmed(false);
                    }}
                  >
                    <SelectTrigger id={`map-col-${spec.key}`}>
                      <SelectValue placeholder="ללא מיפוי" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__unmapped__">— ללא מיפוי —</SelectItem>
                      {parsedTable.headers.map((header) => (
                        <SelectItem key={header} value={header}>
                          {header}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Step 4: Validation Preview */}
        {preview ? (
          <div className="space-y-3 rounded-[var(--radius-nav)] border border-border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[length:var(--fs-secondary)]">
                תצוגה מקדימה ואימות שורות
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="neutral">סה״כ: {preview.totalRows}</Badge>
                <Badge variant="success">תקינות: {preview.validRows.length}</Badge>
                {preview.duplicateCount > 0 ? (
                  <Badge variant="warning">כפילויות: {preview.duplicateCount}</Badge>
                ) : null}
                {preview.missingRelationCount > 0 ? (
                  <Badge variant="error">קשרים חסרים: {preview.missingRelationCount}</Badge>
                ) : null}
                {preview.errorCount > 0 ? (
                  <Badge variant="error">שגיאות: {preview.errorCount}</Badge>
                ) : null}
              </div>
            </div>

            {preview.missingRequiredMappings.length > 0 ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[var(--radius-nav)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-2.5 text-[length:var(--fs-badge)] text-[var(--status-error-fg)]"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <div>
                  חסר מיפוי לשדות חובה: {preview.missingRequiredMappings.join(', ')}.
                </div>
              </div>
            ) : null}

            {/* Row-specific errors */}
            {preview.invalidRows.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[length:var(--fs-badge)] font-semibold text-[var(--status-error-fg)]">
                  שורות שנחסמו ({preview.invalidRows.length}) — הייבוא האטומי נחסם עד לתיקון כל השגיאות:
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-[var(--radius-nav)] border border-[var(--status-error-border)]">
                  {preview.invalidRows.map((row) => (
                    <div key={`err-${row.rowNumber}`} className="p-2.5 text-[length:var(--fs-badge)]">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-foreground">
                        <span>
                          שורה <TechCode>{row.rowNumber}</TechCode>: {row.summaryLabel}
                        </span>
                        <Badge
                          variant={row.status === 'duplicate' ? 'warning' : 'error'}
                        >
                          {row.status === 'duplicate'
                            ? 'כפילות'
                            : row.status === 'missing_relation'
                              ? 'קשר חסר'
                              : 'שגיאת אימות'}
                        </Badge>
                      </div>
                      <ul className="mt-1 list-disc ps-5 text-[var(--status-error-fg)] space-y-0.5">
                        {row.errors.map((err, idx) => (
                          <li key={idx}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Valid rows preview */}
            {preview.validRows.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[length:var(--fs-badge)] font-semibold text-[var(--status-success-fg)]">
                  שורות תקינות המוכנות לייבוא ({preview.validRows.length}):
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-[var(--radius-nav)] border border-border">
                  {preview.validRows.slice(0, 12).map((row) => (
                    <div
                      key={`ok-${row.rowNumber}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[length:var(--fs-badge)]"
                    >
                      <span>
                        שורה <TechCode>{row.rowNumber}</TechCode>: {row.summaryLabel}
                      </span>
                      {row.warnings.length > 0 ? (
                        <span className="text-muted-foreground">{row.warnings.join(' · ')}</span>
                      ) : (
                        <Badge variant="success">תקין</Badge>
                      )}
                    </div>
                  ))}
                  {preview.validRows.length > 12 ? (
                    <div className="px-3 py-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
                      ועוד {preview.validRows.length - 12} שורות תקינות…
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Explicit Confirmation + Atomic Execution */}
            {remote && preview.totalRows > 50 && (
              <p role="alert">ניתן לייבא עד 50 רשומות בכל קובץ. פצלו את הקובץ ונסו שוב.</p>
            )}
            {preview.canImport && (!remote || preview.totalRows <= 50) ? (
              <div className="space-y-3 border-t border-border pt-3">
                <label className="flex cursor-pointer items-start gap-2.5 text-[length:var(--fs-secondary)]">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    אני מאשר/ת ייבוא אטומי של <TechCode>{preview.validRows.length}</TechCode> רשומות
                    מסוג <strong>{IMPORT_ENTITY_LABELS[entity]}</strong> {remote ? 'למסד הנתונים המשותף' : 'למאגר המקומי'}, לאחר
                    בדיקת התצוגה המקדימה.
                  </span>
                </label>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    disabled={!confirmed || isExecuting}
                    onClick={() => void handleExecuteImport()}
                  >
                    <Upload className="h-4 w-4" strokeWidth={1.75} />
                    <span>
                      {isExecuting
                        ? 'מבצע ייבוא אטומי…'
                        : `ביצוע ייבוא אטומי (${preview.validRows.length} רשומות)`}
                    </span>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {executionError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-nav)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-3 text-[length:var(--fs-secondary)] text-[var(--status-error-fg)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <div>{executionError}</div>
          </div>
        ) : null}

        {importSummary ? (
          <output className="flex items-start gap-2 rounded-[var(--radius-nav)] border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-3 text-[length:var(--fs-secondary)] text-[var(--status-success-fg)]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <div>
              הייבוא האטומי הושלם בהצלחה: נוספו <TechCode>{importSummary.importedCount}</TechCode>{' '}
              רשומות מסוג <strong>{IMPORT_ENTITY_LABELS[importSummary.entity]}</strong>.
            </div>
          </output>
        ) : null}
      </CardContent>
    </Card>
  );
}
