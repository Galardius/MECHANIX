import * as React from 'react';
import {
  Bell,
  ChevronDown,
  Download,
  Palette,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {THEME_PALETTES, useTheme} from '@/app/providers/ThemeProvider';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageSection} from '@/components/common/PageSection';
import {DialogLayout} from '@/components/common/DialogLayout';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TaskStatusBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {ProgressBar, RadialGauge} from '@/components/common/OperationalGauges';
import {AppearanceControls} from '@/features/settings/AppearanceControls';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {Checkbox} from '@/components/ui/checkbox';
import {RadioGroup, RadioGroupItem} from '@/components/ui/radio-group';
import {Switch} from '@/components/ui/switch';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Combobox} from '@/components/ui/combobox';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {Badge} from '@/components/ui/badge';
import {Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from '@/components/ui/card';
import {Alert} from '@/components/ui/alert';
import {Separator} from '@/components/ui/separator';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {EmptyState} from '@/components/feedback/EmptyState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {FormField} from '@/components/forms/FormLayout';
import {DataTable, type DataTableColumnDef} from '@/components/tables/DataTable';

interface SampleRow {
  readonly code: string;
  readonly name: string;
  readonly location: string;
  readonly status: 'active' | 'maintenance' | 'down';
}

const SAMPLE_ROWS: readonly SampleRow[] = [
  {code: 'AC-OR-01', name: 'אוטוקלב גיבוי חדר ניתוח', location: 'חדר ניתוח', status: 'active'},
  {code: 'ML-03', name: 'מערכת תפעולית ML-03', location: 'תשתיות טכניות', status: 'maintenance'},
  {code: 'DEMO-CMP-02', name: 'מדחס אוויר טכני (דוגמה)', location: 'חדר מכונות', status: 'down'},
];

const SAMPLE_COLUMNS: DataTableColumnDef<SampleRow, unknown>[] = [
  {
    accessorKey: 'code',
    header: 'מזהה',
    cell: ({row}) => <TechCode className="font-semibold">{row.original.code}</TechCode>,
  },
  {accessorKey: 'name', header: 'תיאור פריט'},
  {accessorKey: 'location', header: 'מיקום'},
  {
    accessorKey: 'status',
    header: 'סטטוס',
    cell: ({row}) => <EquipmentStatusBadge status={row.original.status} />,
  },
];

export function DesignSystemPreviewPage() {
  const {preferences} = useTheme();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [comboVal, setComboVal] = React.useState('AC-OR-01');
  const [selectVal, setSelectVal] = React.useState('fixed');
  const [radioVal, setRadioVal] = React.useState('opt-1');
  const [checkedA, setCheckedA] = React.useState(true);
  const [switchA, setSwitchA] = React.useState(true);

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="קטלוג מערכת העיצוב (פיתוח בלבד)"
        description="סביבת אישור חזותית מבודדת לכל הרכיבים, הטוקנים, הערכות והמצבים. עמוד זה אינו נכלל בניווט הייצור."
        meta={<Badge variant="info">DEV ONLY</Badge>}
      />

      {/* Live Theme / Palette / Density / Text-Size Switcher */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-[var(--interactive-fg)]" strokeWidth={1.75} />
            <CardTitle>בקרת ערכות, מצב, צפיפות וגודל טקסט בזמן אמת</CardTitle>
          </div>
          <CardDescription>
            ערכה פעילה: <TechCode>{preferences.palette}</TechCode> · מצב:{' '}
            <TechCode>{preferences.mode}</TechCode> · צפיפות:{' '}
            <TechCode>{preferences.density}</TechCode> · טקסט:{' '}
            <TechCode>{preferences.textSize}</TechCode>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AppearanceControls />
        </CardContent>
      </Card>

      {/* Typography & BiDi Isolation */}
      <PageSection title="טיפוגרפיה ובידוד כיוון (BiDi)">
        <Card>
          <CardContent className="space-y-4 p-[var(--card-padding)]">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <div className="mech-page-title">כותרת עמוד ראשית — 26px / 22px</div>
                <div className="mech-section-title">כותרת אזור — 20px / 18px</div>
                <div className="mech-card-title">כותרת כרטיס — 16px</div>
                <p className="mech-body">
                  טקסט גוף קריא (15px) בעברית עם שילוב מזהה לטיני מבודד{' '}
                  <TechCode>AC-OR-01</TechCode> ומספר סידורי{' '}
                  <TechCode>SN-DEMO-88412</TechCode> ללא שבירת כיוון.
                </p>
                <p className="mech-secondary text-muted-foreground">
                  טקסט משני (13px) — טקסט עברי ארוך במיוחד שנועד לבדוק עטיפת שורות נקייה והגדלת
                  גודל טקסט ללא חיתוך או גלישה אופקית במובייל ובדסקטופ לצד קוד{' '}
                  <TechCode>MECH:DEMO-GRP-01</TechCode>.
                </p>
              </div>
              <div className="flex flex-col justify-center gap-2 rounded-[var(--radius-dropdown)] border border-border bg-secondary/35 p-4">
                <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                  מדד מספרי טבלאי (Tabular Numerals)
                </span>
                <div className="mech-metric">28 / 25</div>
                <div className="mech-code text-[length:var(--fs-table)] text-muted-foreground">
                  JetBrains Mono · 2026-12-26 · 08-674-0100
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </PageSection>

      {/* Palettes, Operational Colors, Spacing, Radius & Shadows */}
      <PageSection title="צבעים, רדיוס, ריווח והצללה">
        <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>צבעי סטטוס ותדירות (בלתי תלויים בערכה)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <EquipmentStatusBadge status="active" />
                <EquipmentStatusBadge status="maintenance" />
                <EquipmentStatusBadge status="down" />
                <EquipmentStatusBadge status="archived" />
                <TaskStatusBadge status="in_progress" />
              </div>
              <Separator />
              <div className="flex flex-wrap gap-2">
                <FrequencyBadge frequency="monthly" />
                <FrequencyBadge frequency="quarterly" />
                <FrequencyBadge frequency="annual" />
                <FrequencyBadge frequency="exceptional" />
                <ExternalVendorBadge />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>מערכת העיצוב המאוחדת (Barzilai)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {THEME_PALETTES.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-[var(--radius-nav)] border border-border bg-secondary/35 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="mech-code truncate text-[length:var(--fs-secondary)] font-semibold">
                      {p.name}
                    </div>
                    <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                      {p.subtitle}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 rounded-full border border-border"
                      style={{backgroundColor: p.primarySeed}}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-border"
                      style={{backgroundColor: p.secondarySeed}}
                    />
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <RadialGauge value={74} label="מדד דוגמה" tone="dual" size={62} />
                <RadialGauge value={88} label="מדד משני" tone="accent" size={62} />
                <div className="min-w-[140px] flex-1 space-y-2">
                  <ProgressBar value={74} tone="dual" label="התקדמות דו-גוונית" size="md" />
                  <ProgressBar value={56} tone="primary" label="התקדמות תכלת" />
                  <ProgressBar value={82} tone="accent" label="התקדמות מג׳נטה" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </PageSection>

      {/* Buttons & Icon Buttons */}
      <PageSection title="כפתורים וכפתורי אייקון">
        <Card>
          <CardContent className="space-y-4 p-[var(--card-padding)]">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button>ראשי (Primary Cyan)</Button>
              <Button variant="accent">הדגשה (Barzilai Magenta)</Button>
              <Button variant="secondary">משני (Secondary)</Button>
              <Button variant="outline">מסגרת (Outline)</Button>
              <Button variant="ghost">שקוף (Ghost)</Button>
              <Button variant="destructive">
                <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
                <span>פעולה הרסנית</span>
              </Button>
              <Button disabled>מושבת</Button>
              <Button loading>בטעינה</Button>
            </div>
            <Separator />
            <div className="flex flex-wrap items-center gap-2.5">
              <Button size="xs">XS</Button>
              <Button size="sm">SM</Button>
              <Button size="default">Default</Button>
              <Button size="lg">LG</Button>
              <Button size="xl">XL</Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="secondary" size="icon" aria-label="התראות">
                    <Bell className="h-5 w-5" strokeWidth={1.75} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>כפתור אייקון עם הסבר</TooltipContent>
              </Tooltip>
              <Button variant="outline" size="icon-sm" aria-label="הגדרות">
                <Settings className="h-4 w-4" strokeWidth={1.75} />
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageSection>

      {/* Form Controls */}
      <PageSection title="שדות קלט ובקרי טופס">
        <Card>
          <CardContent className="grid grid-cols-1 gap-5 p-[var(--card-padding)] md:grid-cols-2">
            <FormField label="שדה קלט רגיל" htmlFor="ds-input-1" hint="רקע שקוע עדין עם טבעת מיקוד">
              <Input id="ds-input-1" placeholder="הזנת ערך..." />
            </FormField>

            <FormField label="שדה במצב שגיאה" htmlFor="ds-input-err" error="שדה חובה שלא הושלם">
              <Input id="ds-input-err" aria-invalid="true" defaultValue="ערך לא תקין" />
            </FormField>

            <FormField label="בחירה (Select)" htmlFor="ds-select">
              <Select value={selectVal} onValueChange={setSelectVal}>
                <SelectTrigger id="ds-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">לוח שנה קבוע (Fixed Calendar)</SelectItem>
                  <SelectItem value="floating">תזמון צף (Floating)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="תיבת חיפוש ובחירה (Combobox)" htmlFor="ds-combo">
              <Combobox
                id="ds-combo"
                value={comboVal}
                onValueChange={setComboVal}
                options={[
                  {value: 'AC-OR-01', label: 'אוטוקלב גיבוי חדר ניתוח', meta: 'AC-OR-01'},
                  {value: 'ELV-MAIN', label: 'מעלית ראשית', meta: 'ELV-MAIN'},
                  {value: 'US-RED-1', label: 'אמבטיית אולטרסוניק אדומה', meta: 'US-RED-1'},
                ]}
              />
            </FormField>

            <FormField label="תיבת טקסט (Textarea)" htmlFor="ds-textarea" className="md:col-span-2">
              <Textarea id="ds-textarea" placeholder="הערות טכניות..." />
            </FormField>

            <div className="flex flex-wrap items-center gap-6 md:col-span-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="ds-check"
                  checked={checkedA}
                  onCheckedChange={(v) => setCheckedA(Boolean(v))}
                />
                <Label htmlFor="ds-check" className="cursor-pointer">
                  תיבת סימון פעילה
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Switch id="ds-switch" checked={switchA} onCheckedChange={setSwitchA} />
                <Label htmlFor="ds-switch" className="cursor-pointer">
                  מתג הפעלה
                </Label>
              </div>

              <RadioGroup
                value={radioVal}
                onValueChange={setRadioVal}
                className="flex items-center gap-4"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="opt-1" id="ds-r1" />
                  <Label htmlFor="ds-r1" className="cursor-pointer">
                    אפשרות א׳
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="opt-2" id="ds-r2" />
                  <Label htmlFor="ds-r2" className="cursor-pointer">
                    אפשרות ב׳
                  </Label>
                </div>
              </RadioGroup>
            </div>
          </CardContent>
        </Card>
      </PageSection>

      {/* Tabs, Overlays, Dropdowns & Toasts */}
      <PageSection title="טאבים, חלונות, מגירות ותפריטים">
        <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>טאבים עם קו אור מחליק</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="t1">
                <TabsList>
                  <TabsTrigger value="t1">סקירה</TabsTrigger>
                  <TabsTrigger value="t2">תזמונים</TabsTrigger>
                  <TabsTrigger value="t3" disabled>
                    מושבת
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="t1">
                  <p className="mech-secondary text-muted-foreground">
                    הטאב הפעיל מודגש בקו גרדיאנט תכלת-מג׳נטה המחליק בצורה חלקה.
                  </p>
                </TabsContent>
                <TabsContent value="t2">
                  <p className="mech-secondary text-muted-foreground">
                    תוכן טאב תזמונים לדוגמה.
                  </p>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>שכבות צפות והתראות Toast</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span>פתיחת חלון אישור</span>
              </Button>
              <Button variant="secondary" onClick={() => setSheetOpen(true)}>
                <span>פתיחת מגירת פרטים</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <span>תפריט פעולות</span>
                    <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>פעולות לדוגמה</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => toast.info('פעולת ייצוא לדוגמה')}>
                    <Download className="h-4 w-4" strokeWidth={1.75} />
                    <span>ייצוא תצוגה</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => toast.success('נשמר בהצלחה (הדגמה)')}>
                    <Search className="h-4 w-4" strokeWidth={1.75} />
                    <span>בדיקת Toast</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="ghost"
                onClick={() => toast.success('הודעת משוב קצרה (Toast) במצב RTL')}
              >
                הצגת Toast
              </Button>
            </CardContent>
            <CardFooter>
              <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                אזור פעולות מופרד בקו דק ורקע עדין
              </span>
            </CardFooter>
          </Card>
        </div>
      </PageSection>

      {/* Alerts, Table & Feedback States */}
      <PageSection title="הודעות מערכת, טבלה ומצבי משוב">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Alert variant="info" title="מידע תפעולי">
            הודעת מידע מערכתית עם ניגודיות תקינה במצב בהיר וכהה.
          </Alert>
          <Alert variant="success" title="הושלם בהצלחה">
            הפעולה בוצעה ונשמרה כנדרש.
          </Alert>
          <Alert variant="warning" title="דרושה תשומת לב">
            קיים סעיף הדורש אימות לפני סגירה.
          </Alert>
          <Alert variant="error" title="שגיאה או השבתה">
            לא ניתן להשלים את הפעולה ללא מילוי שדות חובה.
          </Alert>
        </div>

        <DataTable columns={SAMPLE_COLUMNS} data={SAMPLE_ROWS} caption="טבלת דוגמה" />

        <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-3">
          <Card>
            <EmptyState
              compact
              title="מצב ריק"
              description="הודעה קצרה כאשר אין רשומות להצגה."
            />
          </Card>
          <Card>
            <LoadingState rows={3} />
          </Card>
          <ErrorState
            title="מצב שגיאה"
            description="דוגמה לכרטיס שגיאה עם כפתור ניסיון חוזר."
            onRetry={() => toast.info('ניסיון חוזר (הדגמה)')}
          />
        </div>
      </PageSection>

      {/* Dialog Preview */}
      <DialogLayout
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="חלון אישור לדוגמה"
        description="חלון זה מדגים לכידת מיקוד, כפתור סגירה נגיש והפרדה ברורה בין התוכן לפעולות."
        size="confirm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              ביטול
            </Button>
            <Button
              onClick={() => {
                setDialogOpen(false);
                toast.success('אושר (הדגמה)');
              }}
            >
              אישור
            </Button>
          </>
        }
      >
        <p className="mech-body text-foreground">
          האם להמשיך בפעולת ההדגמה? לחיצה על Escape תסגור את החלון ותחזיר מיקוד לכפתור הפתיחה.
        </p>
      </DialogLayout>

      {/* Sheet Preview */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="end" size="details">
          <SheetHeader>
            <SheetTitle>מגירת פרטים לדוגמה</SheetTitle>
            <SheetDescription>רוחב מרבי 480px בדסקטופ ומגירה תחתונה בנייד.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <p className="mech-body text-muted-foreground">
              תוכן נגלל עצמאית עם כותרת ואזור פעולות מקובעים.
            </p>
          </SheetBody>
          <SheetFooter>
            <Button variant="secondary" onClick={() => setSheetOpen(false)}>
              סגירה
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}
