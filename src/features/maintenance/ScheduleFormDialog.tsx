import * as React from 'react';
import {Controller, useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {toast} from 'sonner';
import {FREQUENCY_LABELS, SCHEDULING_POLICY_LABELS} from '@shared/constants/labels';
import {getTodayIso} from '@shared/domain/clock';
import {getSchedulingBlockReason} from '@shared/domain/israelCalendar';
import {
  maintenanceScheduleFormSchema,
  type MaintenanceScheduleFormValues,
} from '@shared/schemas/maintenance';
import type {
  DemoUser,
  EquipmentRecord,
  MaintenanceFrequency,
  MaintenanceScheduleRecord,
  SchedulingPolicy,
} from '@shared/types/domain';
import {getMechanixDataService} from '@/services/providerFactory';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Combobox} from '@/components/ui/combobox';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {Textarea} from '@/components/ui/textarea';

export interface ScheduleFormDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly mode: 'create' | 'edit';
  readonly initialSchedule?: MaintenanceScheduleRecord | null;
  readonly defaultEqId?: string;
  readonly defaultDateIso?: string;
  readonly actor: DemoUser;
  readonly equipmentList: readonly EquipmentRecord[];
  readonly onSaved: (record: MaintenanceScheduleRecord) => void;
}

function buildDefaults(
  schedule?: MaintenanceScheduleRecord | null,
  defaultEqId?: string,
  defaultDateIso?: string,
): MaintenanceScheduleFormValues {
  const initialDate = defaultDateIso ?? getTodayIso();
  if (!schedule) {
    return {
      eqId: defaultEqId ?? '',
      title: '',
      frequency: 'quarterly',
      policy: 'fixed_calendar',
      isExternalVendor: false,
      anchorIso: initialDate,
      nextDueIso: initialDate,
      templateNote: '',
    };
  }

  return {
    eqId: schedule.eqId,
    title: schedule.title,
    frequency: schedule.frequency,
    policy: schedule.policy,
    isExternalVendor: schedule.isExternalVendor,
    anchorIso: schedule.anchorIso,
    nextDueIso: schedule.nextDueIso,
    templateNote: schedule.templateNote ?? '',
  };
}

export function ScheduleFormDialog(props: ScheduleFormDialogProps) {
  const {open, onOpenChange, mode, initialSchedule} = props;

  return (
    <DialogLayout
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={mode === 'create' ? 'הוספת תזמון תחזוקה מונעת' : `עריכת תזמון — ${initialSchedule?.schedId ?? ''}`}
      description="תזמון מונע מופרד לחלוטין מביצוע ביקורת ומהמצב התפעולי. ניתן להגדיר ריבוי תזמונים לאותו ציוד."
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button type="submit" form="schedule-crud-form">
            {mode === 'create' ? 'שמירת תזמון' : 'שמירת שינויים'}
          </Button>
        </>
      }
    >
      {open ? (
        <ScheduleFormBody
          key={`${mode}-${initialSchedule?.schedId ?? props.defaultEqId ?? 'new'}-${props.defaultDateIso ?? 'today'}`}
          mode={mode}
          initialSchedule={initialSchedule}
          defaultEqId={props.defaultEqId}
          defaultDateIso={props.defaultDateIso}
          actor={props.actor}
          equipmentList={props.equipmentList}
          onSaved={props.onSaved}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </DialogLayout>
  );
}

interface ScheduleFormBodyProps {
  readonly mode: 'create' | 'edit';
  readonly initialSchedule?: MaintenanceScheduleRecord | null;
  readonly defaultEqId?: string;
  readonly defaultDateIso?: string;
  readonly actor: DemoUser;
  readonly equipmentList: readonly EquipmentRecord[];
  readonly onSaved: (record: MaintenanceScheduleRecord) => void;
  readonly onClose: () => void;
}

function ScheduleFormBody({
  mode,
  initialSchedule,
  defaultEqId,
  defaultDateIso,
  actor,
  equipmentList,
  onSaved,
  onClose,
}: ScheduleFormBodyProps) {
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const activeEquipment = React.useMemo(
    () => equipmentList.filter((e) => e.status !== 'archived'),
    [equipmentList],
  );

  const equipmentOptions = React.useMemo(
    () =>
      activeEquipment.map((eq) => ({
        value: eq.eqId,
        label: eq.name,
        meta: `${eq.eqId} · ${eq.location.department}`,
      })),
    [activeEquipment],
  );

  const form = useForm<MaintenanceScheduleFormValues>({
    resolver: zodResolver(maintenanceScheduleFormSchema),
    defaultValues: buildDefaults(initialSchedule, defaultEqId, defaultDateIso),
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    const result =
      mode === 'create'
        ? await getMechanixDataService().createMaintenanceSchedule(actor, values)
        : await getMechanixDataService().updateMaintenanceSchedule(
            actor,
            initialSchedule?.schedId ?? '',
            values,
          );

    if (!result.ok) {
      setSubmitError(result.error);
      toast.error(result.error);
      return;
    }

    toast.success(
      mode === 'create'
        ? `נוסף תזמון תחזוקה חדש עבור ${result.data.eqId}.`
        : `התזמון ${result.data.schedId} עודכן בהצלחה.`,
    );
    onSaved(result.data);
    onClose();
  });

  return (
    <form id="schedule-crud-form" onSubmit={handleSubmit} className="space-y-4">
      {submitError ? (
        <Alert variant="error" title="לא ניתן לשמור את התזמון">
          {submitError}
        </Alert>
      ) : null}

        <FormField
          label="ציוד משויך"
          htmlFor="sched-form-eq"
          required
          error={form.formState.errors.eqId?.message}
        >
          <Controller
            control={form.control}
            name="eqId"
            render={({field}) => (
              <Combobox
                id="sched-form-eq"
                options={equipmentOptions}
                value={field.value}
                onValueChange={field.onChange}
                placeholder="בחרו ציוד לשיוך התזמון..."
                searchPlaceholder="חיפוש לפי קוד, שם או מחלקה..."
                invalid={Boolean(form.formState.errors.eqId)}
              />
            )}
          />
        </FormField>

        <FormField
          label="כותרת ותיאור התזמון"
          htmlFor="sched-form-title"
          required
          error={form.formState.errors.title?.message}
        >
          <Input
            id="sched-form-title"
            placeholder="לדוגמה: בדיקה רבעונית פנימית / טיפול שנתי ע״י ספק חוץ"
            aria-invalid={Boolean(form.formState.errors.title)}
            {...form.register('title')}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField
            label="תדירות טיפול"
            htmlFor="sched-form-freq"
            required
            error={form.formState.errors.frequency?.message}
          >
            <Controller
              control={form.control}
              name="frequency"
              render={({field}) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="sched-form-freq">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(FREQUENCY_LABELS) as MaintenanceFrequency[]).map((freq) => (
                      <SelectItem key={freq} value={freq}>
                        {FREQUENCY_LABELS[freq]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label="מדיניות תזמון"
            htmlFor="sched-form-policy"
            required
            hint="ברירת מחדל: לוח שנה קבוע (איחור אינו מזיז עוגן)."
            error={form.formState.errors.policy?.message}
          >
            <Controller
              control={form.control}
              name="policy"
              render={({field}) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="sched-form-policy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SCHEDULING_POLICY_LABELS) as SchedulingPolicy[]).map((pol) => (
                      <SelectItem key={pol} value={pol}>
                        {SCHEDULING_POLICY_LABELS[pol]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label="תאריך עוגן קלנדרי"
            htmlFor="sched-form-anchor"
            required
            error={form.formState.errors.anchorIso?.message}
          >
            <Input
              id="sched-form-anchor"
              type="date"
              className="mech-code"
              aria-invalid={Boolean(form.formState.errors.anchorIso)}
              {...form.register('anchorIso')}
            />
          </FormField>

          <FormField
            label="מועד יעד הבא"
            htmlFor="sched-form-due"
            required
            error={form.formState.errors.nextDueIso?.message}
          >
            <Input
              id="sched-form-due"
              type="date"
              className="mech-code"
              aria-invalid={Boolean(form.formState.errors.nextDueIso)}
              {...form.register('nextDueIso')}
            />
          </FormField>
        </div>

        {(() => {
          const watchedDue = form.watch('nextDueIso');
          const blockReason = watchedDue ? getSchedulingBlockReason(watchedDue) : null;
          if (!blockReason) return null;
          return (
            <Alert variant="warning" title={`שים לב: התאריך חל ב${blockReason}`}>
              מומלץ לבחור יום עבודה רגיל (א׳–ה׳) כדי למנוע התנגשות עם חג, צום או סוף שבוע.
            </Alert>
          );
        })()}

        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-dropdown)] border border-border bg-secondary/30 px-3.5 py-2.5">
          <div className="space-y-0.5">
            <div className="text-[length:var(--fs-table)] font-medium text-foreground">
              אחריות ביצוע — גורם חוץ (ספק שירות)
            </div>
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              כאשר כבוי, התזמון משויך לצוות הטכני הפנימי.
            </div>
          </div>
          <Controller
            control={form.control}
            name="isExternalVendor"
            render={({field}) => (
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                aria-label="ביצוע באמצעות גורם חוץ"
              />
            )}
          />
        </div>

        <FormField label="הערת תבנית / הנחיית תכנון (אופציונלי)" htmlFor="sched-form-note">
          <Textarea
            id="sched-form-note"
            rows={2}
            placeholder="אופציונלי — לדוגמה הערת התאמת תבנית ביקורת..."
            {...form.register('templateNote')}
          />
        </FormField>
      </form>
  );
}
