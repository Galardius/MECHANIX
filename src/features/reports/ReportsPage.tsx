import * as React from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  FileSpreadsheet,
  Printer,
  RotateCcw,
} from 'lucide-react';
import {
  CERTIFICATE_STATUS_LABELS,
  EQUIPMENT_STATUS_LABELS,
  FREQUENCY_LABELS,
  INSPECTION_RESULT_LABELS,
  TASK_STATUS_LABELS,
} from '@shared/constants/labels';
import {formatDisplayDate, getCurrentYear, getTodayIso} from '@shared/domain/clock';
import {buildManagementReports} from '@shared/domain/reports';
import {
  buildCsvContent,
  buildXlsxWorkbookBytes,
  type SpreadsheetSheet,
} from '@shared/domain/spreadsheetExport';
import type {VendorCertificateRecord} from '@shared/types/domain';
import {
  useCorrectiveActions,
  useEquipmentList,
  useMaintenanceSchedules,
  useReturnToServiceLog,
  useSignedInspections,
  useVendorCertificates,
} from '@/hooks/useMechanixData';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {
  EquipmentStatusBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {ProgressBar, RadialGauge} from '@/components/common/OperationalGauges';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {AnimatedNumber} from '@/components/motion/AnimatedNumber';
import {SpotlightCard} from '@/components/motion/SpotlightCard';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {ReportsInspectionsAndCertsSection} from './ReportsInspectionsAndCertsSection';

const EMPTY_CERTIFICATES: readonly VendorCertificateRecord[] = [];

const HEBREW_MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
] as const;

type ReportSectionFilter =
  | 'all'
  | 'inventory'
  | 'schedules'
  | 'inspections_actions'
  | 'certificates';

type PrintOrientation = 'portrait' | 'landscape';

function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const {
    data: equipment = [],
    isLoading: eqLoading,
    isError: eqError,
    refetch: refetchEq,
  } = useEquipmentList();
  const {data: schedules = []} = useMaintenanceSchedules();
  const {data: correctiveActions = []} = useCorrectiveActions();
  const {data: rtsLog = []} = useReturnToServiceLog();
  const {data: signedInspections = []} = useSignedInspections();
  const {data: certData} = useVendorCertificates();

  const todayIso = getTodayIso();
  const defaultYear = getCurrentYear();
  const defaultMonth = Number(todayIso.slice(5, 7)) || 1;

  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');
  const [equipmentFilter, setEquipmentFilter] = React.useState<string>('all');
  const [fromIso, setFromIso] = React.useState<string>('');
  const [toIso, setToIso] = React.useState<string>('');
  const [scheduleYear, setScheduleYear] = React.useState<number>(defaultYear);
  const [scheduleMonth, setScheduleMonth] = React.useState<number>(defaultMonth);
  const [sectionFilter, setSectionFilter] = React.useState<ReportSectionFilter>('all');
  const [printOrientation, setPrintOrientation] = React.useState<PrintOrientation>('portrait');

  const alertWindowDays = certData?.alertWindowDays ?? 45;
  const certificates = certData?.items ?? EMPTY_CERTIFICATES;

  const departments = React.useMemo(
    () =>
      Array.from(
        new Set(equipment.filter((e) => e.status !== 'archived').map((e) => e.location.department)),
      ).sort((a, b) => a.localeCompare(b, 'he')),
    [equipment],
  );

  const equipmentChoices = React.useMemo(
    () =>
      equipment
        .filter(
          (e) =>
            e.status !== 'archived' &&
            (departmentFilter === 'all' || e.location.department === departmentFilter),
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'he')),
    [equipment, departmentFilter],
  );

  const effectiveEquipmentFilter =
    equipmentFilter !== 'all' && equipmentChoices.some((item) => item.eqId === equipmentFilter)
      ? equipmentFilter
      : 'all';

  const report = React.useMemo(
    () =>
      buildManagementReports(
        {
          equipment,
          schedules,
          inspections: signedInspections,
          correctiveActions,
          certificates,
          alertWindowDays,
        },
        {
          fromIso: fromIso || undefined,
          toIso: toIso || undefined,
          department: departmentFilter,
          eqId: effectiveEquipmentFilter,
          scheduleYear,
          scheduleMonth,
        },
      ),
    [
      equipment,
      schedules,
      signedInspections,
      correctiveActions,
      certificates,
      alertWindowDays,
      fromIso,
      toIso,
      departmentFilter,
      effectiveEquipmentFilter,
      scheduleYear,
      scheduleMonth,
    ],
  );

  const scopedEqIds = React.useMemo(
    () => new Set(report.scopedEquipment.map((eq) => eq.eqId)),
    [report.scopedEquipment],
  );

  const scopedRtsLog = React.useMemo(
    () =>
      rtsLog.filter((entry) => {
        if (!scopedEqIds.has(entry.eqId)) return false;
        const dateIso = entry.timestampIso.slice(0, 10);
        if (fromIso && dateIso < fromIso) return false;
        if (toIso && dateIso > toIso) return false;
        return true;
      }),
    [rtsLog, scopedEqIds, fromIso, toIso],
  );

  const buildAllSheets = React.useCallback((): SpreadsheetSheet[] => {
    const deptTotalsRecords = report.inventoryByDepartment.reduce(
      (s, r) => s + r.recordCount,
      0,
    );
    const deptTotalsUnits = report.inventoryByDepartment.reduce(
      (s, r) => s + r.physicalUnits,
      0,
    );
    const deptTotalsActive = report.inventoryByDepartment.reduce(
      (s, r) => s + r.activeRecords,
      0,
    );
    const deptTotalsMaint = report.inventoryByDepartment.reduce(
      (s, r) => s + r.maintenanceRecords,
      0,
    );
    const deptTotalsDown = report.inventoryByDepartment.reduce(
      (s, r) => s + r.downRecords,
      0,
    );
    const deptTotalsUnsched = report.inventoryByDepartment.reduce(
      (s, r) => s + r.unscheduledRecords,
      0,
    );

    const famTotalsRecords = report.inventoryByFamily.reduce((s, r) => s + r.recordCount, 0);
    const famTotalsUnits = report.inventoryByFamily.reduce((s, r) => s + r.physicalUnits, 0);
    const famTotalsGroup = report.inventoryByFamily.reduce((s, r) => s + r.groupRecordCount, 0);
    const famTotalsIndiv = report.inventoryByFamily.reduce(
      (s, r) => s + r.individualRecordCount,
      0,
    );

    const annualTotalOccurrences = report.annualMonthTotals.reduce((s, n) => s + n, 0);

    return [
      {
        name: 'מלאי לפי מחלקה',
        headers: [
          'מחלקה',
          'מבנים',
          'רשומות במסד',
          'יחידות פיזיות',
          'כשיר',
          'בתחזוקה',
          'מושבת',
          'לא מתוזמן',
        ],
        rows: report.inventoryByDepartment.map((r) => [
          r.department,
          r.buildings.join(' / '),
          r.recordCount,
          r.physicalUnits,
          r.activeRecords,
          r.maintenanceRecords,
          r.downRecords,
          r.unscheduledRecords,
        ]),
        totalsRow: [
          'סה״כ',
          '',
          deptTotalsRecords,
          deptTotalsUnits,
          deptTotalsActive,
          deptTotalsMaint,
          deptTotalsDown,
          deptTotalsUnsched,
        ],
      },
      {
        name: 'מלאי לפי משפחה',
        headers: [
          'משפחת ציוד',
          'קטגוריה',
          'רשומות במסד',
          'יחידות פיזיות',
          'רשומות פרטניות',
          'רשומות קבוצתיות',
        ],
        rows: report.inventoryByFamily.map((r) => [
          r.family,
          r.category,
          r.recordCount,
          r.physicalUnits,
          r.individualRecordCount,
          r.groupRecordCount,
        ]),
        totalsRow: [
          'סה״כ',
          '',
          famTotalsRecords,
          famTotalsUnits,
          famTotalsIndiv,
          famTotalsGroup,
        ],
      },
      {
        name: 'פיזי מול רשומות',
        headers: ['סוג רשומה', 'מספר רשומות במסד', 'כמות יחידות פיזיות', 'הפרש (פיזי פחות רשומה)'],
        rows: [
          [
            'רשומות פרטניות (individual)',
            report.physicalVsRecords.individualRecords,
            report.physicalVsRecords.individualUnits,
            report.physicalVsRecords.individualUnits - report.physicalVsRecords.individualRecords,
          ],
          [
            'רשומות קבוצתיות (group)',
            report.physicalVsRecords.groupRecords,
            report.physicalVsRecords.groupUnits,
            report.physicalVsRecords.groupUnits - report.physicalVsRecords.groupRecords,
          ],
        ],
        totalsRow: [
          'סה״כ',
          report.physicalVsRecords.totalRecords,
          report.physicalVsRecords.totalPhysicalUnits,
          report.physicalVsRecords.unitToRecordDelta,
        ],
      },
      {
        name: 'סטטוס כשירות ציוד',
        headers: ['מזהה ציוד', 'שם ציוד', 'מחלקה', 'מבנה', 'כמות פיזית', 'סטטוס כשירות', 'תזמון'],
        rows: report.scopedEquipment.map((eq) => [
          eq.eqId,
          eq.name,
          eq.location.department,
          eq.location.building,
          eq.quantity,
          EQUIPMENT_STATUS_LABELS[eq.status],
          eq.isUnscheduled ? 'לא מתוזמן במכוון' : 'מתוזמן',
        ]),
        totalsRow: [
          'סה״כ',
          `${report.scopedEquipment.length} רשומות`,
          '',
          '',
          report.physicalVsRecords.totalPhysicalUnits,
          '',
          '',
        ],
      },
      {
        name: `תוכנית חודשית ${scheduleMonth}-${scheduleYear}`,
        headers: ['תאריך יעד', 'מזהה תזמון', 'מזהה ציוד', 'ציוד', 'מחלקה', 'משימה', 'תדירות', 'מבצע'],
        rows: report.monthlySchedule.map((row) => [
          formatDisplayDate(row.dueIso),
          row.schedId,
          row.eqId,
          row.eqName,
          row.department,
          row.title,
          FREQUENCY_LABELS[row.frequency],
          row.isExternalVendor ? 'גורם חוץ' : 'צוות פנימי',
        ]),
        totalsRow: ['סה״כ מופעים בחודש', report.monthlySchedule.length, '', '', '', '', '', ''],
      },
      {
        name: `תוכנית שנתית ${scheduleYear}`,
        headers: [
          'מזהה ציוד',
          'ציוד',
          'מחלקה',
          'משימה',
          'תדירות',
          ...HEBREW_MONTHS,
          'סה״כ בשנה',
        ],
        rows: report.annualSchedule.map((row) => [
          row.eqId,
          row.eqName,
          row.department,
          row.title,
          FREQUENCY_LABELS[row.frequency],
          ...Array.from({length: 12}, (_, idx) => (row.months.includes(idx + 1) ? '●' : '')),
          row.totalOccurrencesInYear,
        ]),
        totalsRow: [
          'סה״כ חודשי',
          `${report.annualSchedule.length} תזמונים`,
          '',
          '',
          '',
          ...report.annualMonthTotals,
          annualTotalOccurrences,
        ],
      },
      {
        name: 'קרב ואיחורים',
        headers: [
          'סיווג',
          'פער ימים מהיום',
          'מועד יעד',
          'מזהה ציוד',
          'ציוד',
          'מחלקה',
          'משימה',
          'מבצע',
        ],
        rows: [...report.overdueMaintenance, ...report.upcomingMaintenance].map((row) => [
          row.bucket === 'overdue' ? 'באיחור' : row.bucket === 'due_soon' ? 'קרוב (עד 14 יום)' : 'מתוכנן',
          row.daysDelta,
          formatDisplayDate(row.schedule.nextDueIso),
          row.schedule.eqId,
          row.schedule.eqName,
          row.schedule.department,
          row.schedule.title,
          row.schedule.isExternalVendor ? 'גורם חוץ' : 'צוות פנימי',
        ]),
        totalsRow: [
          'סה״כ',
          `איחור: ${report.overdueMaintenance.length}`,
          `קרוב/מתוכנן: ${report.upcomingMaintenance.length}`,
          '',
          '',
          '',
          '',
          '',
        ],
      },
      {
        name: 'ביקורות שהושלמו',
        headers: ['מזהה ביקורת', 'תאריך', 'מזהה ציוד', 'ציוד', 'חותם', 'תוצאה', 'סעיפי ליקוי'],
        rows: report.completedInspections.map((insp) => [
          insp.inspectionId,
          formatDisplayDate(insp.inspectionDate),
          insp.eqId,
          insp.eqName,
          insp.signatureName,
          INSPECTION_RESULT_LABELS[insp.result],
          insp.failedItemsCount,
        ]),
        totalsRow: [
          'סה״כ ביקורות',
          report.completedInspections.length,
          '',
          '',
          '',
          `עם ליקויים: ${report.inspectionsWithDeficiencies.length}`,
          report.completedInspections.reduce((s, i) => s + i.failedItemsCount, 0),
        ],
      },
      {
        name: 'ביקורות עם ליקויים',
        headers: ['מזהה ביקורת', 'תאריך', 'מזהה ציוד', 'ציוד', 'חותם', 'סטטוס תוצאה', 'סעיפי ליקוי'],
        rows: report.inspectionsWithDeficiencies.map((insp) => [
          insp.inspectionId,
          formatDisplayDate(insp.inspectionDate),
          insp.eqId,
          insp.eqName,
          insp.signatureName,
          INSPECTION_RESULT_LABELS[insp.result],
          insp.failedItemsCount,
        ]),
        totalsRow: [
          'סה״כ',
          report.inspectionsWithDeficiencies.length,
          '',
          '',
          '',
          '',
          report.inspectionsWithDeficiencies.reduce((s, i) => s + i.failedItemsCount, 0),
        ],
      },
      {
        name: 'פעולות מתקנות פתוחות',
        headers: ['מזהה פעולה', 'מזהה ציוד', 'ציוד', 'מיקום', 'כותרת', 'סטטוס', 'אחראי', 'יעד'],
        rows: report.openCorrectiveActions.map((act) => [
          act.actionId,
          act.eqId,
          act.eqName,
          act.locationLabel,
          act.title,
          TASK_STATUS_LABELS[act.status],
          act.assigneeName,
          formatDisplayDate(act.dueIso),
        ]),
        totalsRow: ['סה״כ פתוחות', report.openCorrectiveActions.length, '', '', '', '', '', ''],
      },
      {
        name: 'אישורי ספקים',
        headers: [
          'ספק',
          'סוג אישור',
          'מספר אישור',
          'תוקף עד',
          'ימים לפקיעה',
          'סטטוס',
          'אימות',
        ],
        rows: report.certificatesAll.map((row) => [
          row.certificate.vendorName,
          row.certificate.certificateType,
          row.certificate.certificateNumber,
          formatDisplayDate(row.certificate.expiresIso),
          row.evaluation.daysUntilExpiry,
          CERTIFICATE_STATUS_LABELS[row.evaluation.status],
          row.certificate.verificationStatus === 'verified' ? 'מאומת' : 'ממתין לאימות',
        ]),
        totalsRow: [
          'סה״כ אישורים',
          report.certificatesAll.length,
          `דורשים טיפול: ${report.certificatesApproachingOrExpired.length}`,
          '',
          '',
          '',
          '',
        ],
      },
    ];
  }, [report, scheduleMonth, scheduleYear]);

  const handleExportCsv = () => {
    const sheets = buildAllSheets();
    // Choose section-appropriate CSV sheet (defaulting to equipment readiness/status inventory)
    const targetSheet =
      sectionFilter === 'schedules'
        ? sheets[4]
        : sectionFilter === 'inspections_actions'
          ? sheets[9]
          : sectionFilter === 'certificates'
            ? sheets[10]
            : sheets[3];
    const csvContent = buildCsvContent(
      targetSheet.headers,
      targetSheet.rows,
      targetSheet.totalsRow,
    );
    const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
    triggerDownloadBlob(blob, `mechanix-report-${sectionFilter}-${todayIso}.csv`);
  };

  const handleExportXlsx = () => {
    const sheets = buildAllSheets();
    const bytes = buildXlsxWorkbookBytes(sheets);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerDownloadBlob(blob, `mechanix-management-reports-${todayIso}.xlsx`);
  };

  const handleResetFilters = () => {
    setDepartmentFilter('all');
    setEquipmentFilter('all');
    setFromIso('');
    setToIso('');
    setScheduleYear(defaultYear);
    setScheduleMonth(defaultMonth);
    setSectionFilter('all');
  };

  const showInventory = sectionFilter === 'all' || sectionFilter === 'inventory';
  const showSchedules = sectionFilter === 'all' || sectionFilter === 'schedules';
  const showInspectionsActions =
    sectionFilter === 'all' || sectionFilter === 'inspections_actions';
  const showCertificates = sectionFilter === 'all' || sectionFilter === 'certificates';

  const hasActiveFilters =
    departmentFilter !== 'all' ||
    equipmentFilter !== 'all' ||
    fromIso !== '' ||
    toIso !== '' ||
    scheduleYear !== defaultYear ||
    scheduleMonth !== defaultMonth ||
    sectionFilter !== 'all';

  if (eqLoading) {
    return (
      <PageContainer maxWidth="dashboard">
        <Card>
          <LoadingState rows={4} />
        </Card>
      </PageContainer>
    );
  }

  if (eqError) {
    return (
      <PageContainer maxWidth="dashboard">
        <ErrorState title="טעינת הדוחות נכשלה" onRetry={() => void refetchEq()} />
      </PageContainer>
    );
  }

  const totalAnnualOccurrences = report.annualMonthTotals.reduce((s, n) => s + n, 0);

  return (
    <PageContainer maxWidth="dashboard" className="print-bw-report">
      {printOrientation === 'landscape' ? (
        <style media="print">{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      ) : (
        <style media="print">{'@page { size: A4 portrait; margin: 12mm; }'}</style>
      )}

      <PageHeader
        title="דוחות תחזוקה, כשירות וליקויים"
        description={`דוחות הנהלה ותפעול עדכניים נכון ל־${formatDisplayDate(todayIso)}.`}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>ייצוא CSV</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleExportXlsx}>
              <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
              <span>ייצוא XLSX</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              <span>הדפסת דוח A4</span>
            </Button>
          </div>
        }
      />

      {/* Print-only report metadata header */}
      <div className="hidden print:block border-b border-border pb-2 text-[length:var(--fs-secondary)]">
        <div className="font-bold">
          MECHANIX — דוח הנהלה ותחזוקה · תאריך הפקה: {formatDisplayDate(todayIso)}
        </div>
        <div>
          מחלקה: {departmentFilter === 'all' ? 'כל המחלקות' : departmentFilter} · ציוד:{' '}
          {equipmentFilter === 'all' ? 'כל הציוד' : equipmentFilter} · תקופה:{' '}
          {fromIso ? formatDisplayDate(fromIso) : 'ללא הגבלה'} עד{' '}
          {toIso ? formatDisplayDate(toIso) : 'ללא הגבלה'} · תכנון: {HEBREW_MONTHS[scheduleMonth - 1]}{' '}
          {scheduleYear}
        </div>
      </div>

      {/* Interactive Filters Toolbar */}
      <Card className="no-print">
        <CardContent className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label
                htmlFor="report-section-filter"
                className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
              >
                קבוצת דוחות
              </label>
              <Select
                value={sectionFilter}
                onValueChange={(v) => setSectionFilter(v as ReportSectionFilter)}
              >
                <SelectTrigger id="report-section-filter" aria-label="בחירת קבוצת דוחות">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">כל 11 דוחות ההנהלה</SelectItem>
                  <SelectItem value="inventory">מלאי, משפחות וכשירות</SelectItem>
                  <SelectItem value="schedules">תוכנית חודשית, שנתית ואיחורים</SelectItem>
                  <SelectItem value="inspections_actions">ביקורות ופעולות מתקנות</SelectItem>
                  <SelectItem value="certificates">אישורי ספקים</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="report-dept-filter"
                className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
              >
                מחלקה
              </label>
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger id="report-dept-filter" aria-label="סינון דוח לפי מחלקה">
                  <SelectValue placeholder="כל המחלקות" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">כל המחלקות ({departments.length})</SelectItem>
                  {departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="report-eq-filter"
                className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
              >
                ציוד ספציפי
              </label>
              <Select value={equipmentFilter} onValueChange={setEquipmentFilter}>
                <SelectTrigger id="report-eq-filter" aria-label="סינון דוח לפי ציוד">
                  <SelectValue placeholder="כל הציוד" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">כל הציוד ({equipmentChoices.length})</SelectItem>
                  {equipmentChoices.map((eq) => (
                    <SelectItem key={eq.eqId} value={eq.eqId}>
                      {eq.name} ({eq.eqId})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="report-print-orientation"
                className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
              >
                פריסת הדפסת A4
              </label>
              <Select
                value={printOrientation}
                onValueChange={(v) => setPrintOrientation(v as PrintOrientation)}
              >
                <SelectTrigger id="report-print-orientation" aria-label="פריסת הדפסת A4">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portrait">A4 לאורך (Portrait)</SelectItem>
                  <SelectItem value="landscape">A4 לרוחב (Landscape — מומלץ למטריצה שנתית)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <PageToolbar
            className="pt-1"
            start={
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="report-from-date"
                    className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
                  >
                    מתאריך (ביקורות/פעולות/יעדים)
                  </label>
                  <Input
                    id="report-from-date"
                    type="date"
                    value={fromIso}
                    onChange={(e) => setFromIso(e.target.value)}
                    className="w-[160px]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="report-to-date"
                    className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
                  >
                    עד תאריך
                  </label>
                  <Input
                    id="report-to-date"
                    type="date"
                    value={toIso}
                    onChange={(e) => setToIso(e.target.value)}
                    className="w-[160px]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="report-sched-month"
                    className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
                  >
                    חודש לתוכנית חודשית
                  </label>
                  <Select
                    value={String(scheduleMonth)}
                    onValueChange={(v) => setScheduleMonth(Number(v))}
                  >
                    <SelectTrigger id="report-sched-month" className="w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {HEBREW_MONTHS.map((label, idx) => (
                        <SelectItem key={label} value={String(idx + 1)}>
                          {label} ({idx + 1})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="report-sched-year"
                    className="block text-[length:var(--fs-badge)] font-medium text-muted-foreground"
                  >
                    שנת תוכנית שנתית
                  </label>
                  <Select
                    value={String(scheduleYear)}
                    onValueChange={(v) => setScheduleYear(Number(v))}
                  >
                    <SelectTrigger id="report-sched-year" className="w-[110px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[defaultYear - 1, defaultYear, defaultYear + 1].map((yr) => (
                        <SelectItem key={yr} value={String(yr)}>
                          {yr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            }
            end={
              hasActiveFilters ? (
                <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  <span>איפוס מסננים</span>
                </Button>
              ) : null
            }
          />
        </CardContent>
      </Card>

      {/* Executive KPI Summary (Real Counts Only — Never Fabricated Percentages) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SpotlightCard luminous staggerIndex={0}>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              רשומות ויחידות פיזיות
            </div>
            <div className="mech-metric mt-1 text-foreground">
              <AnimatedNumber value={report.physicalVsRecords.totalRecords} />
            </div>
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              <TechCode>{report.physicalVsRecords.totalPhysicalUnits}</TechCode> יחידות פיזיות ·{' '}
              {report.scopedEquipment.filter((e) => e.isUnscheduled).length} לא מתוזמנים
            </div>
          </CardContent>
        </SpotlightCard>

        <SpotlightCard luminous staggerIndex={1}>
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">כשירות ציוד</div>
              <div className="mech-metric mt-1 text-[var(--status-success-fg)]">
                <AnimatedNumber
                  value={
                    report.operationalStatusBreakdown.find((s) => s.status === 'active')
                      ?.recordCount ?? 0
                  }
                />
              </div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                {report.operationalStatusBreakdown.find((s) => s.status === 'maintenance')
                  ?.recordCount ?? 0}{' '}
                בתחזוקה ·{' '}
                {report.operationalStatusBreakdown.find((s) => s.status === 'down')?.recordCount ??
                  0}{' '}
                מושבתים
              </div>
            </div>
            {report.physicalVsRecords.totalRecords > 0 ? (
              <RadialGauge
                size={56}
                strokeWidth={5}
                tone="dual"
                label="שיעור ציוד פעיל"
                value={
                  ((report.operationalStatusBreakdown.find((s) => s.status === 'active')
                    ?.recordCount ?? 0) /
                    report.physicalVsRecords.totalRecords) *
                  100
                }
              />
            ) : null}
          </CardContent>
        </SpotlightCard>

        <SpotlightCard luminous staggerIndex={2}>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              תחזוקה באיחור / פעולות פתוחות
            </div>
            <div className="mech-metric mt-1 text-foreground">
              <AnimatedNumber value={report.overdueMaintenance.length} /> /{' '}
              <AnimatedNumber value={report.openCorrectiveActions.length} />
            </div>
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              {report.upcomingMaintenance.length} תחזוקות קרבות · {report.closedCorrectiveActions.length}{' '}
              פעולות שנסגרו
            </div>
          </CardContent>
        </SpotlightCard>

        <SpotlightCard luminous staggerIndex={3}>
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                ביקורות ואישורי ספקים
              </div>
              <div className="mech-metric mt-1 text-foreground">
                <AnimatedNumber value={report.completedInspections.length} />
              </div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                {report.inspectionsWithDeficiencies.length} בוצעו עם ליקויים ·{' '}
                {report.certificatesApproachingOrExpired.length} אישורים לטיפול
              </div>
            </div>
            {report.completedInspections.length > 0 ? (
              <RadialGauge
                size={56}
                strokeWidth={5}
                tone="accent"
                label="שיעור ביקורות ללא ליקויים"
                value={
                  ((report.completedInspections.length -
                    report.inspectionsWithDeficiencies.length) /
                    report.completedInspections.length) *
                  100
                }
              />
            ) : null}
          </CardContent>
        </SpotlightCard>
      </div>

      {/* SECTION 1: Inventory & Operational Status (Reports 1, 2, 3, 10) */}
      {showInventory ? (
        <div className="space-y-4">
          {/* Report 3 + Report 10 */}
          <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
            <Card className="print-section overflow-hidden">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>כמויות פיזיות מול רשומות במסד הנתונים</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                    <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          סוג רשומה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          רשומות במסד
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          יחידות פיזיות
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          הפרש יחידות
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-foreground">
                          רשומות פרטניות (יחידה בודדת)
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.individualRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.individualUnits}</TechCode>
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          <TechCode>
                            {report.physicalVsRecords.individualUnits -
                              report.physicalVsRecords.individualRecords}
                          </TechCode>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-foreground">
                          רשומות קבוצתיות (מספר יחידות ברשומה)
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.groupRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.groupUnits}</TechCode>
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          <TechCode>
                            +{report.physicalVsRecords.groupUnits - report.physicalVsRecords.groupRecords}
                          </TechCode>
                        </td>
                      </tr>
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                      <tr>
                        <td className="px-4 py-2.5">סה״כ במלאי המסונן</td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalPhysicalUnits}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>+{report.physicalVsRecords.unitToRecordDelta}</TechCode>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card className="print-section overflow-hidden">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>סטטוס כשירות ציוד תפעולי</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                    <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          סטטוס תפעולי
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          רשומות במסד
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          יחידות פיזיות
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          התפלגות
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.operationalStatusBreakdown.map((row) => {
                        const pct =
                          report.physicalVsRecords.totalRecords > 0
                            ? (row.recordCount / report.physicalVsRecords.totalRecords) * 100
                            : 0;
                        const barTone =
                          row.status === 'active'
                            ? 'success'
                            : row.status === 'maintenance'
                              ? 'warning'
                              : row.status === 'down'
                                ? 'error'
                                : 'primary';
                        return (
                          <tr key={row.status}>
                            <td className="px-4 py-2.5">
                              <EquipmentStatusBadge status={row.status} />
                            </td>
                            <td className="px-4 py-2.5 font-medium">
                              <TechCode>{row.recordCount}</TechCode>
                            </td>
                            <td className="px-4 py-2.5">
                              <TechCode>{row.physicalUnits}</TechCode>
                            </td>
                            <td className="min-w-[110px] px-4 py-2.5">
                              <ProgressBar
                                value={pct}
                                tone={barTone}
                                label={`התפלגות ${EQUIPMENT_STATUS_LABELS[row.status]}`}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                      <tr>
                        <td className="px-4 py-2.5">סה״כ</td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalPhysicalUnits}</TechCode>
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          <TechCode>{report.physicalVsRecords.totalRecords > 0 ? '100%' : '—'}</TechCode>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Report 1: Inventory by department */}
          <Card className="print-section overflow-hidden">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle>מלאי ציוד לפי מחלקה ({report.inventoryByDepartment.length} מחלקות)</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {report.inventoryByDepartment.length === 0 ? (
                <EmptyState compact icon={BarChart3} title="אין רשומות ציוד בסינון הנוכחי" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                    <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          מחלקה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          מבנה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          רשומות
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          יחידות פיזיות
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          כשיר
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          בתחזוקה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          מושבת
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          לא מתוזמן
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.inventoryByDepartment.map((row) => (
                        <tr key={row.department}>
                          <td className="px-4 py-2 font-medium text-foreground">{row.department}</td>
                          <td className="px-4 py-2 text-muted-foreground">
                            {row.buildings.join(' / ')}
                          </td>
                          <td className="px-4 py-2">
                            <TechCode>{row.recordCount}</TechCode>
                          </td>
                          <td className="px-4 py-2 font-medium">
                            <TechCode>{row.physicalUnits}</TechCode>
                          </td>
                          <td className="px-4 py-2">
                            <TechCode>{row.activeRecords}</TechCode>
                          </td>
                          <td className="px-4 py-2">
                            <TechCode>{row.maintenanceRecords}</TechCode>
                          </td>
                          <td className="px-4 py-2">
                            <TechCode>{row.downRecords}</TechCode>
                          </td>
                          <td className="px-4 py-2 text-muted-foreground">
                            <TechCode>{row.unscheduledRecords}</TechCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                      <tr>
                        <td className="px-4 py-2.5">סה״כ</td>
                        <td className="px-4 py-2.5">—</td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalPhysicalUnits}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>
                            {report.inventoryByDepartment.reduce((s, r) => s + r.activeRecords, 0)}
                          </TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>
                            {report.inventoryByDepartment.reduce(
                              (s, r) => s + r.maintenanceRecords,
                              0,
                            )}
                          </TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>
                            {report.inventoryByDepartment.reduce((s, r) => s + r.downRecords, 0)}
                          </TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>
                            {report.inventoryByDepartment.reduce(
                              (s, r) => s + r.unscheduledRecords,
                              0,
                            )}
                          </TechCode>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Report 2: Inventory by family */}
          <Card className="print-section overflow-hidden">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle>מלאי ציוד לפי משפחה ({report.inventoryByFamily.length} משפחות)</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {report.inventoryByFamily.length === 0 ? (
                <EmptyState compact icon={BarChart3} title="אין משפחות ציוד בסינון הנוכחי" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                    <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          משפחת ציוד
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          קטגוריה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          רשומות במסד
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          יחידות פיזיות
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          פרטני
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          קבוצתי
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.inventoryByFamily.map((row) => (
                        <tr key={`${row.category}-${row.family}`}>
                          <td className="px-4 py-2 font-medium text-foreground">{row.family}</td>
                          <td className="px-4 py-2 text-muted-foreground">{row.category}</td>
                          <td className="px-4 py-2">
                            <TechCode>{row.recordCount}</TechCode>
                          </td>
                          <td className="px-4 py-2 font-medium">
                            <TechCode>{row.physicalUnits}</TechCode>
                          </td>
                          <td className="px-4 py-2">
                            <TechCode>{row.individualRecordCount}</TechCode>
                          </td>
                          <td className="px-4 py-2">
                            <TechCode>{row.groupRecordCount}</TechCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                      <tr>
                        <td className="px-4 py-2.5">סה״כ</td>
                        <td className="px-4 py-2.5">—</td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.totalPhysicalUnits}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.individualRecords}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{report.physicalVsRecords.groupRecords}</TechCode>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION 2: Schedules & Overdue/Upcoming (Reports 4, 5, 6) */}
      {showSchedules ? (
        <div className="space-y-4">
          {/* Report 6: Overdue & Upcoming Maintenance */}
          <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
            <Card className="print-section overflow-hidden">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>תחזוקה באיחור ({report.overdueMaintenance.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {report.overdueMaintenance.length === 0 ? (
                  <EmptyState compact icon={Calendar} title="אין משימות תחזוקה באיחור בסינון זה" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                      <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                        <tr>
                          <th scope="col" className="px-4 py-2 text-start font-semibold">
                            ציוד ומשימה
                          </th>
                          <th scope="col" className="px-4 py-2 text-start font-semibold">
                            יעד
                          </th>
                          <th scope="col" className="px-4 py-2 text-start font-semibold">
                            איחור
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {report.overdueMaintenance.map((row) => (
                          <tr key={row.schedule.schedId}>
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-foreground">
                                {row.schedule.eqName}
                              </div>
                              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                                <TechCode>{row.schedule.eqId}</TechCode> · {row.schedule.title}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <TechCode>{formatDisplayDate(row.schedule.nextDueIso)}</TechCode>
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant="error">{Math.abs(row.daysDelta)} ימים</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="print-section overflow-hidden">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>תחזוקה קרבה ומתוכננת ({report.upcomingMaintenance.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {report.upcomingMaintenance.length === 0 ? (
                  <EmptyState compact icon={Calendar} title="אין תחזוקה קרבה בטווח הנבחר" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                      <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                        <tr>
                          <th scope="col" className="px-4 py-2 text-start font-semibold">
                            ציוד ומשימה
                          </th>
                          <th scope="col" className="px-4 py-2 text-start font-semibold">
                            מועד יעד
                          </th>
                          <th scope="col" className="px-4 py-2 text-start font-semibold">
                            תדירות
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {report.upcomingMaintenance.slice(0, 15).map((row) => (
                          <tr key={row.schedule.schedId}>
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-foreground">
                                {row.schedule.eqName}
                              </div>
                              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                                <TechCode>{row.schedule.eqId}</TechCode> · {row.schedule.title}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <TechCode>{formatDisplayDate(row.schedule.nextDueIso)}</TechCode>
                              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                                בעוד {row.daysDelta} ימים
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <FrequencyBadge frequency={row.schedule.frequency} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      {report.upcomingMaintenance.length > 15 ? (
                        <tfoot className="border-t border-border bg-secondary/35 text-[length:var(--fs-badge)] text-muted-foreground">
                          <tr>
                            <td colSpan={3} className="px-4 py-2">
                              מוצגות 15 הרשומות הקרובות ביותר מתוך {report.upcomingMaintenance.length}. הרשימה המלאה זמינה בייצוא XLSX.
                            </td>
                          </tr>
                        </tfoot>
                      ) : null}
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Report 4: Monthly Maintenance Schedule */}
          <Card className="print-section overflow-hidden">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle>
                תוכנית תחזוקה חודשית — {HEBREW_MONTHS[scheduleMonth - 1]} {scheduleYear} (
                {report.monthlySchedule.length} מופעים)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {report.monthlySchedule.length === 0 ? (
                <EmptyState
                  compact
                  icon={Calendar}
                  title={`אין משימות מתוזמנות לחודש ${HEBREW_MONTHS[scheduleMonth - 1]} ${scheduleYear}`}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                    <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          תאריך יעד
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          ציוד
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          מחלקה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          משימת תחזוקה
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          תדירות
                        </th>
                        <th scope="col" className="px-4 py-2 text-start font-semibold">
                          מבצע
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.monthlySchedule.map((row) => (
                        <tr key={`${row.schedId}-${row.dueIso}`}>
                          <td className="px-4 py-2 font-medium">
                            <TechCode>{formatDisplayDate(row.dueIso)}</TechCode>
                          </td>
                          <td className="px-4 py-2">
                            <div className="font-medium text-foreground">{row.eqName}</div>
                            <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                              {row.eqId}
                            </TechCode>
                          </td>
                          <td className="px-4 py-2 text-muted-foreground">{row.department}</td>
                          <td className="px-4 py-2">{row.title}</td>
                          <td className="px-4 py-2">
                            <FrequencyBadge frequency={row.frequency} />
                          </td>
                          <td className="px-4 py-2 text-muted-foreground">
                            {row.isExternalVendor ? 'גורם חוץ' : 'צוות פנימי'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                      <tr>
                        <td colSpan={6} className="px-4 py-2">
                          סה״כ מופעים מתוכננים ב{HEBREW_MONTHS[scheduleMonth - 1]} {scheduleYear}:{' '}
                          <TechCode>{report.monthlySchedule.length}</TechCode>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Report 5: Annual Maintenance Schedule Matrix */}
          <Card className="print-section overflow-hidden">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle>
                תוכנית תחזוקה שנתית {scheduleYear} ({report.annualSchedule.length} תזמונים ·{' '}
                {totalAnnualOccurrences} מופעים)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {report.annualSchedule.length === 0 ? (
                <EmptyState compact icon={Calendar} title="אין תזמונים פעילים בסינון זה" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-start text-[length:var(--fs-badge)]">
                    <thead className="border-b border-border bg-secondary/50 text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-start font-semibold">
                          ציוד ומשימה
                        </th>
                        {HEBREW_MONTHS.map((m, idx) => (
                          <th
                            key={m}
                            scope="col"
                            className="px-1.5 py-2 text-center font-semibold"
                            title={m}
                          >
                            {idx + 1}
                          </th>
                        ))}
                        <th scope="col" className="px-2 py-2 text-center font-semibold">
                          סה״כ
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.annualSchedule.map((row) => (
                        <tr key={row.schedId}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-foreground">{row.eqName}</div>
                            <div className="text-muted-foreground">
                              <TechCode>{row.eqId}</TechCode> · {row.title}
                            </div>
                          </td>
                          {Array.from({length: 12}, (_, idx) => {
                            const active = row.months.includes(idx + 1);
                            return (
                              <td
                                key={`${row.schedId}-m-${idx + 1}`}
                                className="px-1.5 py-2 text-center font-bold"
                              >
                                {active ? '●' : ''}
                              </td>
                            );
                          })}
                          <td className="px-2 py-2 text-center font-semibold">
                            <TechCode>{row.totalOccurrencesInYear}</TechCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                      <tr>
                        <td className="px-3 py-2">סה״כ מופעים חודשי</td>
                        {report.annualMonthTotals.map((total, idx) => (
                          <td key={`tot-m-${idx + 1}`} className="px-1.5 py-2 text-center">
                            <TechCode>{total}</TechCode>
                          </td>
                        ))}
                        <td className="px-2 py-2 text-center">
                          <TechCode>{totalAnnualOccurrences}</TechCode>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <ReportsInspectionsAndCertsSection
        report={report}
        scopedRtsLog={scopedRtsLog}
        alertWindowDays={alertWindowDays}
        showInspectionsActions={showInspectionsActions}
        showCertificates={showCertificates}
      />
    </PageContainer>
  );
}
