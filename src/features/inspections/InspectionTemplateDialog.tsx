import {useFieldArray, useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {ArrowDown, ArrowUp, Plus, Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {
  inspectionTemplateFormSchema,
  type InspectionTemplateFormValues,
} from '@shared/schemas/batch2';
import type {DemoUser, InspectionTemplate} from '@shared/types/domain';
import {getMechanixDataService} from '@/services/providerFactory';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';

interface InspectionTemplateDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly actor: DemoUser;
  readonly editingTemplate: InspectionTemplate | null;
  readonly familySuggestions: readonly string[];
  readonly onSaved: (template: InspectionTemplate) => void;
}

function buildDefaultValues(editing: InspectionTemplate | null): InspectionTemplateFormValues {
  if (editing) {
    return {
      title: editing.title,
      model: editing.model,
      equipmentFamily: editing.equipmentFamily ?? '',
      requireNaJustification: editing.requireNaJustification,
      items: editing.items.map((item) => ({
        section: item.section ?? '',
        label: item.label,
        isMandatory: item.isMandatory,
        isCritical: item.isCritical,
      })),
    };
  }
  return {
    title: '',
    model: 'single_equipment',
    equipmentFamily: '',
    requireNaJustification: true,
    items: [
      {
        section: 'בדיקה חזותית כללית',
        label: 'סעיף בדיקה כללי (דוגמה סינתטית)',
        isMandatory: true,
        isCritical: false,
      },
    ],
  };
}

function InspectionTemplateDialogBody({
  actor,
  editingTemplate,
  familySuggestions,
  onCancel,
  onSaved,
}: {
  readonly actor: DemoUser;
  readonly editingTemplate: InspectionTemplate | null;
  readonly familySuggestions: readonly string[];
  readonly onCancel: () => void;
  readonly onSaved: (template: InspectionTemplate) => void;
}) {
  const form = useForm<InspectionTemplateFormValues>({
    resolver: zodResolver(inspectionTemplateFormSchema),
    defaultValues: buildDefaultValues(editingTemplate),
  });

  const {fields, append, remove, move} = useFieldArray({
    control: form.control,
    name: 'items',
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    const res = editingTemplate
      ? await getMechanixDataService().updateInspectionTemplate(actor, editingTemplate.templateId, values)
      : await getMechanixDataService().createInspectionTemplate(actor, values);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(
      editingTemplate
        ? `התבנית עודכנה למהדורה ${res.data.version ?? 1} מבלי לשנות דוחות היסטוריים.`
        : `נוצרה תבנית ביקורת חדשה (${res.data.templateId}).`,
    );
    onSaved(res.data);
  });

  const nextVersion = editingTemplate ? (editingTemplate.version ?? 1) + 1 : 1;

  return (
    <form id="inspection-template-form" onSubmit={handleSubmit} className="space-y-4">
      {editingTemplate ? (
        <Alert variant="info" title={`עריכת תבנית · מהדורה הבאה: ${nextVersion}`}>
          שמירת שינויים תקדם את התבנית למהדורה {nextVersion}. כל דוחות הביקורת שנחתמו בעבר שומרים
          צילום מצב בלתי ניתן לשינוי של המהדורה שבה בוצעו.
        </Alert>
      ) : (
        <Alert variant="info" title="תבנית ביקורת סינתטית להדגמה">
          הגדירו סעיפי בדיקה מותאמים, סעיפי חובה וסעיפים קריטיים. אין להזין נהלי בטיחות רפואיים
          בדויים או הוראות יצרן שלא אושרו.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          label="שם תבנית הביקורת"
          htmlFor="tpl-title"
          required
          error={form.formState.errors.title?.message}
          className="sm:col-span-2"
        >
          <Input
            id="tpl-title"
            placeholder="לדוגמה: תבנית ביקורת תקופתית — מערכות מיזוג (דוגמה)"
            aria-invalid={Boolean(form.formState.errors.title)}
            {...form.register('title')}
          />
        </FormField>

        <FormField label="מודל ביצוע" htmlFor="tpl-model" required>
          <select
            id="tpl-model"
            className="mech-field h-[var(--control-h-md)] w-full px-3 text-[length:var(--fs-table)]"
            {...form.register('model')}
          >
            <option value="single_equipment">דגם ציוד יחיד</option>
            <option value="fleet_round">דגם סבב קבוצה</option>
          </select>
        </FormField>

        <FormField
          label="שיוך למשפחת ציוד"
          htmlFor="tpl-family"
          error={form.formState.errors.equipmentFamily?.message}
        >
          <Input
            id="tpl-family"
            list="tpl-family-suggestions"
            placeholder="לדוגמה: מיזוג אוויר / מנופים / חשמל"
            {...form.register('equipmentFamily')}
          />
          <datalist id="tpl-family-suggestions">
            {familySuggestions.map((fam) => (
              <option key={fam} value={fam}>
                {fam}
              </option>
            ))}
          </datalist>
        </FormField>
      </div>

      <label className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-dropdown)] border border-border bg-secondary/30 px-3 py-2.5 text-[length:var(--fs-secondary)]">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--primary)]"
          {...form.register('requireNaJustification')}
        />
        <span className="font-medium text-foreground">
          חייב הזנת נימוק בעת סימון סעיף כ״לא רלוונטי״ (NA)
        </span>
      </label>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[length:var(--fs-table)] font-semibold text-foreground">
              סעיפי הבדיקה בתבנית ({fields.length})
            </div>
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              חלוקה למקטעים, סימון סעיפי חובה וסעיפים קריטיים נגזרים מהתבנית בלבד.
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() =>
              append({
                section: fields[fields.length - 1]?.section ?? '',
                label: '',
                isMandatory: true,
                isCritical: false,
              })
            }
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>הוספת סעיף</span>
          </Button>
        </div>

        {form.formState.errors.items?.root?.message ? (
          <p className="text-[length:var(--fs-badge)] font-medium text-[var(--status-error-fg)]">
            {form.formState.errors.items.root.message}
          </p>
        ) : null}

        <div className="space-y-2.5">
          {fields.map((field, idx) => {
            const labelError = form.formState.errors.items?.[idx]?.label?.message;
            return (
              <div
                key={field.id}
                className="space-y-2.5 rounded-[var(--radius-dropdown)] border border-border bg-card p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="neutral">סעיף {String(idx + 1).padStart(2, '0')}</Badge>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={idx === 0}
                      onClick={() => move(idx, idx - 1)}
                      aria-label={`הזזת סעיף ${idx + 1} למעלה`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={idx === fields.length - 1}
                      onClick={() => move(idx, idx + 1)}
                      aria-label={`הזזת סעיף ${idx + 1} למטה`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={fields.length <= 1}
                      onClick={() => remove(idx)}
                      aria-label={`הסרת סעיף ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <Input
                      placeholder="מקטע (לדוגמה: בטיחות / תפעול)"
                      aria-label={`מקטע לסעיף ${idx + 1}`}
                      {...form.register(`items.${idx}.section`)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      placeholder="תיאור סעיף הבדיקה..."
                      aria-label={`תיאור סעיף ${idx + 1}`}
                      aria-invalid={Boolean(labelError)}
                      {...form.register(`items.${idx}.label`)}
                    />
                    {labelError ? (
                      <p className="mt-1 text-[length:var(--fs-badge)] text-[var(--status-error-fg)]">
                        {labelError}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[length:var(--fs-badge)]">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-[var(--primary)]"
                      {...form.register(`items.${idx}.isMandatory`)}
                    />
                    <span>סעיף חובה בתבנית</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-[var(--primary)]"
                      {...form.register(`items.${idx}.isCritical`)}
                    />
                    <span>סעיף קריטי</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          ביטול
        </Button>
        <Button type="submit" size="sm">
          {editingTemplate ? `שמירה כמהדורה ${nextVersion}` : 'יצירת תבנית'}
        </Button>
      </div>
    </form>
  );
}

export function InspectionTemplateDialog({
  open,
  onOpenChange,
  actor,
  editingTemplate,
  familySuggestions,
  onSaved,
}: InspectionTemplateDialogProps) {
  return (
    <DialogLayout
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={editingTemplate ? `עריכת תבנית ביקורת (${editingTemplate.templateId})` : 'יצירת תבנית ביקורת חדשה'}
      description="ניהול תבניות ביקורת וסעיפי חובה (מנהל מערכת בלבד)."
    >
      {open ? (
        <InspectionTemplateDialogBody
          key={editingTemplate?.templateId ?? 'new-template'}
          actor={actor}
          editingTemplate={editingTemplate}
          familySuggestions={familySuggestions}
          onCancel={() => onOpenChange(false)}
          onSaved={(tpl) => {
            onSaved(tpl);
            onOpenChange(false);
          }}
        />
      ) : null}
    </DialogLayout>
  );
}
