import * as React from 'react';
import {Controller, useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {toast} from 'sonner';
import {EQUIPMENT_STATUS_LABELS} from '@shared/constants/labels';
import {equipmentFormSchema, type EquipmentFormValues} from '@shared/schemas/equipment';
import type {
  DemoUser,
  EquipmentOperationalStatus,
  EquipmentRecord,
  ManagedCategoryRecord,
  ManagedLocationRecord,
} from '@shared/types/domain';
import {getMechanixDataService} from '@/services/providerFactory';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';
import {Alert} from '@/components/ui/alert';

export interface EquipmentFormDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly mode: 'create' | 'edit';
  readonly initialEquipment?: EquipmentRecord | null;
  readonly actor: DemoUser;
  readonly categories: readonly ManagedCategoryRecord[];
  readonly locations: readonly ManagedLocationRecord[];
  readonly onSaved: (record: EquipmentRecord) => void;
}

const CUSTOM_LOCATION = '__custom__';

function toDefaults(equipment?: EquipmentRecord | null): EquipmentFormValues {
  if (!equipment) {
    return {
      eqId: '',
      name: '',
      family: '',
      category: '',
      recordKind: 'individual',
      quantity: 1,
      manufacturer: '',
      model: '',
      serialNumber: '',
      assetNumber: '',
      qrCode: '',
      building: '',
      floor: '',
      department: '',
      room: '',
      status: 'active',
      isUnscheduled: true,
      unscheduledReason: '',
      templateNote: '',
    };
  }

  return {
    eqId: equipment.eqId,
    name: equipment.name,
    family: equipment.family,
    category: equipment.category,
    recordKind: equipment.recordKind,
    quantity: equipment.quantity,
    manufacturer: equipment.manufacturer ?? '',
    model: equipment.model ?? '',
    serialNumber: equipment.serialNumber ?? '',
    assetNumber: equipment.assetNumber ?? '',
    qrCode: equipment.qrCode ?? '',
    building: equipment.location.building,
    floor: equipment.location.floor ?? '',
    department: equipment.location.department,
    room: equipment.location.room ?? '',
    status: equipment.status,
    isUnscheduled: equipment.isUnscheduled,
    unscheduledReason: equipment.unscheduledReason ?? '',
    templateNote: equipment.templateNote ?? '',
  };
}

export function EquipmentFormDialog(props: EquipmentFormDialogProps) {
  const {open, onOpenChange, mode, initialEquipment} = props;

  return (
    <DialogLayout
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={mode === 'create' ? 'הוספת ציוד חדש' : `עריכת ציוד — ${initialEquipment?.eqId ?? ''}`}
      description={
        mode === 'create'
          ? 'הוספת רשומת ציוד חדשה למאגר ההדגמה המבודד. ציוד חדש אינו מתוזמן אוטומטית.'
          : 'עדכון נתוני זיהוי, מיקום וסיווג. שינוי פרטים מסתנכרן אוטומטית עם לוח הטיפולים.'
      }
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button type="submit" form="equipment-crud-form">
            {mode === 'create' ? 'שמירת ציוד' : 'שמירת שינויים'}
          </Button>
        </>
      }
    >
      {open ? (
        <EquipmentFormBody
          key={`${mode}-${initialEquipment?.eqId ?? 'new'}`}
          mode={mode}
          initialEquipment={initialEquipment}
          actor={props.actor}
          categories={props.categories}
          locations={props.locations}
          onSaved={props.onSaved}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </DialogLayout>
  );
}

interface EquipmentFormBodyProps {
  readonly mode: 'create' | 'edit';
  readonly initialEquipment?: EquipmentRecord | null;
  readonly actor: DemoUser;
  readonly categories: readonly ManagedCategoryRecord[];
  readonly locations: readonly ManagedLocationRecord[];
  readonly onSaved: (record: EquipmentRecord) => void;
  readonly onClose: () => void;
}

function EquipmentFormBody({
  mode,
  initialEquipment,
  actor,
  categories,
  locations,
  onSaved,
  onClose,
}: EquipmentFormBodyProps) {
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const activeCategories = React.useMemo(
    () => categories.filter((c) => !c.isArchived),
    [categories],
  );
  const activeLocations = React.useMemo(
    () => locations.filter((l) => !l.isArchived),
    [locations],
  );

  const [selectedPresetLoc, setSelectedPresetLoc] = React.useState<string>(() => {
    if (!initialEquipment) {
      return CUSTOM_LOCATION;
    }
    const match = activeLocations.find(
      (l) =>
        l.building === initialEquipment.location.building &&
        l.department === initialEquipment.location.department &&
        (l.floor ?? '') === (initialEquipment.location.floor ?? '') &&
        (l.room ?? '') === (initialEquipment.location.room ?? ''),
    );
    return match?.locationId ?? CUSTOM_LOCATION;
  });

  const form = useForm<EquipmentFormValues>({
    resolver: zodResolver(equipmentFormSchema),
    defaultValues: toDefaults(initialEquipment),
  });

  const recordKind = useWatch({control: form.control, name: 'recordKind'});
  React.useEffect(() => {
    if (recordKind === 'individual' && form.getValues('quantity') !== 1) {
      form.setValue('quantity', 1, {shouldValidate: true});
    }
  }, [recordKind, form]);

  const handleSelectPresetLocation = (locationId: string) => {
    setSelectedPresetLoc(locationId);
    if (locationId === CUSTOM_LOCATION) {
      return;
    }
    const found = activeLocations.find((l) => l.locationId === locationId);
    if (found) {
      form.setValue('building', found.building, {shouldValidate: true});
      form.setValue('department', found.department, {shouldValidate: true});
      form.setValue('floor', found.floor ?? '', {shouldValidate: true});
      form.setValue('room', found.room ?? '', {shouldValidate: true});
    }
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    const result =
      mode === 'create'
        ? await getMechanixDataService().createEquipment(actor, values)
        : await getMechanixDataService().updateEquipment(actor, initialEquipment?.eqId ?? values.eqId, values);

    if (!result.ok) {
      setSubmitError(result.error);
      toast.error(result.error);
      return;
    }

    toast.success(
      mode === 'create'
        ? `הציוד ${result.data.eqId} נוסף בהצלחה (ללא יצירת תזמון אוטומטי).`
        : `פרטי הציוד ${result.data.eqId} עודכנו בהצלחה.`,
    );
    onSaved(result.data);
    onClose();
  });

  const statusOptions: readonly EquipmentOperationalStatus[] =
    mode === 'edit' && initialEquipment?.status === 'archived'
      ? ['active', 'maintenance', 'down', 'archived']
      : ['active', 'maintenance', 'down'];

  return (
    <form id="equipment-crud-form" onSubmit={handleSubmit} className="space-y-4">
      {submitError ? (
        <Alert variant="error" title="לא ניתן לשמור את הרשומה">
          {submitError}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <FormField
          label="מזהה ציוד (קוד ייחודי)"
          htmlFor="eq-form-id"
          required
          error={form.formState.errors.eqId?.message}
        >
          <Input
            id="eq-form-id"
            className="mech-code"
            dir="ltr"
            disabled={mode === 'edit'}
            placeholder="לדוגמה: DEMO-EQ-10"
            aria-invalid={Boolean(form.formState.errors.eqId)}
            {...form.register('eqId')}
          />
        </FormField>

        <FormField
          label="שם הציוד"
          htmlFor="eq-form-name"
          required
          error={form.formState.errors.name?.message}
        >
          <Input
            id="eq-form-name"
            placeholder="תיאור ברור של הציוד..."
            aria-invalid={Boolean(form.formState.errors.name)}
            {...form.register('name')}
          />
        </FormField>

        <FormField
          label="קטגוריה"
          htmlFor="eq-form-category"
          required
          error={form.formState.errors.category?.message}
        >
          <Input
            id="eq-form-category"
            list="mechanix-categories-datalist"
            placeholder="בחירה או הזנת קטגוריה..."
            aria-invalid={Boolean(form.formState.errors.category)}
            {...form.register('category')}
          />
          <datalist id="mechanix-categories-datalist">
            {activeCategories.map((cat) => (
              <option key={cat.categoryId} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </datalist>
        </FormField>

          <FormField
            label="משפחת ציוד"
            htmlFor="eq-form-family"
            required
            error={form.formState.errors.family?.message}
          >
            <Input
              id="eq-form-family"
              placeholder="לדוגמה: אוטוקלבים, מדחסים..."
              aria-invalid={Boolean(form.formState.errors.family)}
              {...form.register('family')}
            />
          </FormField>

          <FormField
            label="סוג רשומה"
            htmlFor="eq-form-kind"
            required
            error={form.formState.errors.recordKind?.message}
          >
            <Controller
              control={form.control}
              name="recordKind"
              render={({field}) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="eq-form-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">יחידה בודדת</SelectItem>
                    <SelectItem value="group">קבוצת ציוד (כמות פיזית)</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label="כמות פיזית"
            htmlFor="eq-form-qty"
            required
            error={form.formState.errors.quantity?.message}
          >
            <Input
              id="eq-form-qty"
              type="number"
              min={1}
              max={9999}
              className="mech-code"
              disabled={recordKind === 'individual'}
              aria-invalid={Boolean(form.formState.errors.quantity)}
              {...form.register('quantity', {valueAsNumber: true})}
            />
          </FormField>

          <FormField
            label="סטטוס תפעולי"
            htmlFor="eq-form-status"
            required
            error={form.formState.errors.status?.message}
          >
            <Controller
              control={form.control}
              name="status"
              render={({field}) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="eq-form-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((st) => (
                      <SelectItem key={st} value={st}>
                        {EQUIPMENT_STATUS_LABELS[st]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label="קוד QR"
            htmlFor="eq-form-qr"
            hint="אופציונלי — בהשארה ריקה ייווצר MECH:<קוד ציוד>."
            error={form.formState.errors.qrCode?.message}
          >
            <Input
              id="eq-form-qr"
              className="mech-code"
              dir="ltr"
              placeholder="MECH:DEMO-EQ-10"
              {...form.register('qrCode')}
            />
          </FormField>
        </div>

        {/* Technical Identifiers */}
        <div className="grid grid-cols-1 gap-3.5 rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-3.5 sm:grid-cols-2">
          <FormField label="יצרן" htmlFor="eq-form-manufacturer">
            <Input id="eq-form-manufacturer" placeholder="אופציונלי" {...form.register('manufacturer')} />
          </FormField>
          <FormField label="דגם" htmlFor="eq-form-model">
            <Input id="eq-form-model" className="mech-code" placeholder="אופציונלי" {...form.register('model')} />
          </FormField>
          <FormField label="מספר סידורי" htmlFor="eq-form-serial">
            <Input
              id="eq-form-serial"
              className="mech-code"
              dir="ltr"
              placeholder="אופציונלי — נבדק לכפילויות"
              {...form.register('serialNumber')}
            />
          </FormField>
          <FormField label="מספר נכס" htmlFor="eq-form-asset">
            <Input
              id="eq-form-asset"
              className="mech-code"
              dir="ltr"
              placeholder="אופציונלי — נבדק לכפילויות"
              {...form.register('assetNumber')}
            />
          </FormField>
        </div>

        {/* Location & Department */}
        <div className="space-y-3 rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-3.5">
          <FormField label="בחירת מיקום קיים (ממלא שדות מיקום)" htmlFor="eq-form-preset-loc">
            <Select value={selectedPresetLoc} onValueChange={handleSelectPresetLocation}>
              <SelectTrigger id="eq-form-preset-loc">
                <SelectValue placeholder="בחירת מיקום מוגדר או הזנה ידנית" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={CUSTOM_LOCATION}>הזנת מיקום חופשית / מותאמת</SelectItem>
                {activeLocations.map((loc) => (
                  <SelectItem key={loc.locationId} value={loc.locationId}>
                    {[loc.department, loc.building, loc.floor, loc.room].filter(Boolean).join(' · ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField
              label="מחלקה"
              htmlFor="eq-form-department"
              required
              error={form.formState.errors.department?.message}
            >
              <Input
                id="eq-form-department"
                placeholder="לדוגמה: אספקה סטרילית"
                aria-invalid={Boolean(form.formState.errors.department)}
                {...form.register('department')}
              />
            </FormField>
            <FormField
              label="מבנה"
              htmlFor="eq-form-building"
              required
              error={form.formState.errors.building?.message}
            >
              <Input
                id="eq-form-building"
                placeholder="לדוגמה: מבנה כירורגי"
                aria-invalid={Boolean(form.formState.errors.building)}
                {...form.register('building')}
              />
            </FormField>
            <FormField label="קומה" htmlFor="eq-form-floor">
              <Input id="eq-form-floor" placeholder="אופציונלי" {...form.register('floor')} />
            </FormField>
            <FormField label="חדר / אזור" htmlFor="eq-form-room">
              <Input id="eq-form-room" placeholder="אופציונלי" {...form.register('room')} />
            </FormField>
          </div>
        </div>

        <FormField
          label="הערת תבנית / הסבר אי־תזמון (אופציונלי)"
          htmlFor="eq-form-unscheduled-reason"
        >
          <Textarea
            id="eq-form-unscheduled-reason"
            rows={2}
            placeholder="לדוגמה: תזמון עצמאי או הערה מקצועית לתבנית ביקורת..."
            {...form.register('unscheduledReason')}
          />
        </FormField>
      </form>
  );
}
