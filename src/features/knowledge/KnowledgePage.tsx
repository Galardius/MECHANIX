import * as React from 'react';
import {Link, useSearch} from '@tanstack/react-router';
import {
  Archive,
  BookOpen,
  FileText,
  Filter,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Wrench,
} from 'lucide-react';
import {toast} from 'sonner';
import {KNOWLEDGE_KIND_LABELS} from '@shared/constants/labels';
import {formatDisplayDate} from '@shared/domain/clock';
import {hasPermission} from '@shared/domain/permissions';
import type {KnowledgeEntry} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useEquipmentFamilies,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useKnowledgeEntries,
} from '@/hooks/useDemoData';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {TechCode} from '@/components/common/StatusIndicators';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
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

function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function KnowledgePage() {
  const search = useSearch({strict: false}) as {docId?: string; eqId?: string};
  const {activeUserId} = useTheme();
  const {currentUser} = useCatalogActor(activeUserId);
  const {data: equipmentList = []} = useEquipmentList();
  const {data: families = []} = useEquipmentFamilies();
  const [showArchived, setShowArchived] = React.useState(false);

  const {
    data: entries = [],
    isLoading,
    isError,
    refetch,
  } = useKnowledgeEntries({includeArchived: showArchived});
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const canWrite = currentUser ? hasPermission(currentUser.role, 'report_corrective_action') : false;
  const isAdmin = currentUser ? hasPermission(currentUser.role, 'manage_users_and_base_data') : false;

  const [query, setQuery] = React.useState(() => search.eqId ?? '');
  const [kindFilter, setKindFilter] = React.useState<'all' | 'fault' | 'guide'>('all');
  const [familyFilter, setFamilyFilter] = React.useState<string>('all');
  const [selectedEntry, setSelectedEntry] = React.useState<KnowledgeEntry | null>(null);
  const [dismissedUrlDocId, setDismissedUrlDocId] = React.useState<string | null>(null);

  // Create / Edit dialog state
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingEntry, setEditingEntry] = React.useState<KnowledgeEntry | null>(null);
  const [formKind, setFormKind] = React.useState<'fault' | 'guide'>('fault');
  const [formTitle, setFormTitle] = React.useState('');
  const [formErrorCode, setFormErrorCode] = React.useState('');
  const [formFamily, setFormFamily] = React.useState('');
  const [formModel, setFormModel] = React.useState('');
  const [formLinkedEqIds, setFormLinkedEqIds] = React.useState<string[]>([]);
  const [formSummary, setFormSummary] = React.useState('');
  const [formSymptomsText, setFormSymptomsText] = React.useState('');
  const [formCausesText, setFormCausesText] = React.useState('');
  const [formStepsText, setFormStepsText] = React.useState('');
  const [formResolutionText, setFormResolutionText] = React.useState('');
  const [formParts, setFormParts] = React.useState('');
  const [formDocRefsText, setFormDocRefsText] = React.useState('');

  const equipmentById = React.useMemo(
    () => new Map(equipmentList.map((eq) => [eq.eqId, eq])),
    [equipmentList],
  );

  const activeEquipment = React.useMemo(
    () => equipmentList.filter((eq) => eq.status !== 'archived'),
    [equipmentList],
  );

  const deepLinkedEntry = React.useMemo(() => {
    if (!search.docId || dismissedUrlDocId === search.docId) return null;
    return entries.find((entry) => entry.docId === search.docId) ?? null;
  }, [search.docId, dismissedUrlDocId, entries]);

  const activeDetailEntry = selectedEntry ?? deepLinkedEntry;

  const availableFamilies = React.useMemo(() => {
    const set = new Set<string>();
    for (const fam of families) set.add(fam.name);
    for (const entry of entries) {
      if (entry.equipmentFamily) set.add(entry.equipmentFamily);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'he'));
  }, [families, entries]);

  const filteredEntries = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) {
        return false;
      }
      if (familyFilter !== 'all' && item.equipmentFamily !== familyFilter) {
        return false;
      }
      if (normalized) {
        const haystack = [
          item.code,
          item.errorCode ?? '',
          item.title,
          item.summary,
          item.equipmentFamily ?? '',
          item.relatedModel ?? '',
          item.parts ?? '',
          item.partsNote ?? '',
          ...(item.linkedEquipmentIds ?? []),
          ...(item.symptoms ?? []),
          ...(item.possibleCauses ?? []),
          ...(item.diagnosticSteps ?? []),
          ...(item.resolutionInstructions ?? []),
          ...(item.documentReferences ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalized)) {
          return false;
        }
      }
      return true;
    });
  }, [entries, query, kindFilter, familyFilter]);

  const faultCount = entries.filter((e) => !e.isArchived && e.kind === 'fault').length;
  const guideCount = entries.filter((e) => !e.isArchived && e.kind === 'guide').length;

  const openCreateDialog = () => {
    setEditingEntry(null);
    setFormKind('fault');
    setFormTitle('');
    setFormErrorCode('');
    setFormFamily('');
    setFormModel('');
    setFormLinkedEqIds([]);
    setFormSummary('');
    setFormSymptomsText('');
    setFormCausesText('');
    setFormStepsText('');
    setFormResolutionText('');
    setFormParts('');
    setFormDocRefsText('');
    setFormOpen(true);
  };

  const openEditDialog = (entry: KnowledgeEntry) => {
    setEditingEntry(entry);
    setFormKind(entry.kind);
    setFormTitle(entry.title);
    setFormErrorCode(entry.errorCode ?? '');
    setFormFamily(entry.equipmentFamily ?? '');
    setFormModel(entry.relatedModel ?? '');
    setFormLinkedEqIds([...(entry.linkedEquipmentIds ?? [])]);
    setFormSummary(entry.summary);
    setFormSymptomsText((entry.symptoms ?? []).join('\n'));
    setFormCausesText((entry.possibleCauses ?? []).join('\n'));
    setFormStepsText((entry.diagnosticSteps ?? []).join('\n'));
    setFormResolutionText((entry.resolutionInstructions ?? []).join('\n'));
    setFormParts(entry.parts ?? entry.partsNote ?? '');
    setFormDocRefsText((entry.documentReferences ?? []).join('\n'));
    setFormOpen(true);
  };

  const toggleLinkedEquipment = (eqId: string) => {
    setFormLinkedEqIds((prev) =>
      prev.includes(eqId) ? prev.filter((id) => id !== eqId) : [...prev, eqId],
    );
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const payload = {
      kind: formKind,
      title: formTitle,
      errorCode: formErrorCode,
      equipmentFamily: formFamily,
      relatedModel: formModel,
      linkedEquipmentIds: formLinkedEqIds,
      summary: formSummary,
      symptoms: splitLines(formSymptomsText),
      possibleCauses: splitLines(formCausesText),
      diagnosticSteps: splitLines(formStepsText),
      resolutionInstructions: splitLines(formResolutionText),
      parts: formParts,
      documentReferences: splitLines(formDocRefsText),
    };

    const result = editingEntry
      ? await getMechanixDataService().updateKnowledgeEntry(currentUser, editingEntry.docId, payload)
      : await getMechanixDataService().addKnowledgeEntry(currentUser, payload);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData(['knowledge', 'equipment', 'search']);
    setFormOpen(false);
    if (selectedEntry && editingEntry && selectedEntry.docId === editingEntry.docId) {
      setSelectedEntry(result.data);
    }
    toast.success(
      editingEntry
        ? `רשומת הידע ${result.data.code} עודכנה.`
        : `נוספה רשומה ${result.data.code} למאגר הידע (הדגמה).`,
    );
  };

  const handleToggleArchive = async (entry: KnowledgeEntry) => {
    if (!currentUser) return;
    const res = await getMechanixDataService().setKnowledgeEntryArchived(
      currentUser,
      entry.docId,
      !entry.isArchived,
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    invalidateDemoData(['knowledge', 'equipment', 'search']);
    if (selectedEntry?.docId === entry.docId) {
      setSelectedEntry(res.data);
    }
    toast.success(
      res.data.isArchived
        ? `הרשומה ${res.data.code} הועברה לארכיון.`
        : `הרשומה ${res.data.code} שוחזרה למאגר הפעיל.`,
    );
  };

  if (isLoading) {
    return (
      <PageContainer maxWidth="dashboard">
        <Card>
          <LoadingState rows={4} />
        </Card>
      </PageContainer>
    );
  }

  if (isError) {
    return (
      <PageContainer maxWidth="dashboard">
        <ErrorState title="טעינת מאגר הידע נכשלה" onRetry={() => void refetch()} />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="מאגר ידע וספר תקלות"
        description="תיעוד תקלות חוזרות, קודי שגיאה, חלקי חילוף (parts), הנחיות פתרון והפניות למסמכים טכניים (תוכן הדגמה סינתטי בלבד)."
        meta={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="warning">{faultCount} רשומות תקלה</Badge>
            <Badge variant="info">{guideCount} מדריכים ונהלים</Badge>
          </div>
        }
        actions={
          canWrite ? (
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>הוספת רשומת ידע</span>
            </Button>
          ) : null
        }
      />

      <PageToolbar
        start={
          <>
            <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש לפי קוד שגיאה, כותרת, ציוד, סימפטום או חלקי חילוף..."
                aria-label="חיפוש במאגר ידע"
                className="ps-9"
              />
            </div>

            <Select
              value={kindFilter}
              onValueChange={(v) => setKindFilter(v as 'all' | 'fault' | 'guide')}
            >
              <SelectTrigger className="w-[155px]" aria-label="סינון לפי סוג רשומה">
                <SelectValue placeholder="כל הסוגים" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">כל הרשומות</SelectItem>
                <SelectItem value="fault">{KNOWLEDGE_KIND_LABELS.fault}</SelectItem>
                <SelectItem value="guide">{KNOWLEDGE_KIND_LABELS.guide}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={familyFilter} onValueChange={setFamilyFilter}>
              <SelectTrigger className="w-[175px]" aria-label="סינון לפי משפחת ציוד">
                <SelectValue placeholder="כל משפחות הציוד" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">כל משפחות הציוד</SelectItem>
                {availableFamilies.map((fam) => (
                  <SelectItem key={fam} value={fam}>
                    {fam}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--primary)]"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              <span>הצגת ארכיון</span>
            </label>
          </>
        }
        end={
          query || kindFilter !== 'all' || familyFilter !== 'all' ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery('');
                setKindFilter('all');
                setFamilyFilter('all');
              }}
            >
              <Filter className="h-4 w-4" strokeWidth={1.75} />
              <span>ניקוי סינון</span>
            </Button>
          ) : null
        }
      />

      {filteredEntries.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="לא נמצאו רשומות תואמות במאגר הידע"
            description="נסו לחפש לפי קוד תקלה, קוד שגיאה, דגם ציוד או שם חלק חילוף."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredEntries.map((entry) => {
            const partsDisplay = entry.parts ?? entry.partsNote;
            return (
              <Card
                key={entry.docId}
                className={entry.isArchived ? 'flex flex-col opacity-75' : 'flex flex-col'}
              >
                <CardHeader className="border-b border-border pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TechCode className="text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                          {entry.code}
                        </TechCode>
                        {entry.errorCode ? (
                          <Badge variant="error">
                            <TechCode>{entry.errorCode}</TechCode>
                          </Badge>
                        ) : null}
                        <Badge variant={entry.kind === 'fault' ? 'warning' : 'info'}>
                          {entry.kind === 'fault' ? (
                            <Wrench className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>{KNOWLEDGE_KIND_LABELS[entry.kind]}</span>
                        </Badge>
                        {entry.isArchived ? <Badge variant="archived">בארכיון</Badge> : null}
                      </div>
                      <CardTitle className="text-[length:var(--fs-card-title)]">
                        {entry.title}
                      </CardTitle>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-3 pt-3.5">
                  <div className="space-y-3">
                    <p className="text-[length:var(--fs-secondary)] text-muted-foreground">
                      {entry.summary}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
                      {entry.equipmentFamily ? (
                        <Badge variant="neutral">{entry.equipmentFamily}</Badge>
                      ) : null}
                      {entry.relatedModel ? (
                        <Badge variant="outline">
                          דגם: <TechCode>{entry.relatedModel}</TechCode>
                        </Badge>
                      ) : null}
                      {entry.linkedEquipmentIds?.map((eqId) => (
                        <Link
                          key={eqId}
                          to="/equipment/$id"
                          params={{id: eqId}}
                          className="inline-flex items-center rounded-[var(--radius-badge)] border border-border bg-secondary/50 px-2 py-0.5 text-[length:var(--fs-badge)] font-medium text-[var(--interactive-fg)] hover:underline"
                        >
                          <TechCode>{eqId}</TechCode>
                        </Link>
                      ))}
                    </div>

                    {/* Mandatory parts display whenever present (AGENTS.md Rule 9) */}
                    {partsDisplay ? (
                      <div className="rounded-[var(--radius-dropdown)] border border-border bg-secondary/45 px-3 py-2 text-[length:var(--fs-secondary)]">
                        <div className="flex items-center gap-1.5 font-semibold text-foreground">
                          <Package
                            className="h-4 w-4 shrink-0 text-[var(--interactive-fg)]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>חלקי חילוף (parts):</span>
                        </div>
                        <div className="mt-0.5 text-muted-foreground">{partsDisplay}</div>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                      עודכן: <TechCode>{formatDisplayDate(entry.updatedIso)}</TechCode>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canWrite ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => openEditDialog(entry)}
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>עריכה</span>
                        </Button>
                      ) : null}
                      {isAdmin ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => handleToggleArchive(entry)}
                        >
                          {entry.isArchived ? (
                            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                          ) : (
                            <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                          )}
                          <span>{entry.isArchived ? 'שחזור' : 'ארכיון'}</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => setSelectedEntry(entry)}
                      >
                        צפייה בפירוט
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detail Dialog */}
      <DialogLayout
        open={activeDetailEntry !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedEntry(null);
            if (search.docId) setDismissedUrlDocId(search.docId);
          }
        }}
        title={activeDetailEntry?.title ?? ''}
        description={
          activeDetailEntry
            ? `${activeDetailEntry.code}${activeDetailEntry.errorCode ? ` · קוד שגיאה ${activeDetailEntry.errorCode}` : ''} · ${KNOWLEDGE_KIND_LABELS[activeDetailEntry.kind]}`
            : undefined
        }
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {canWrite && activeDetailEntry ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditDialog(activeDetailEntry)}
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                  <span>עריכת רשומה</span>
                </Button>
              ) : null}
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSelectedEntry(null);
                if (search.docId) setDismissedUrlDocId(search.docId);
              }}
            >
              סגירה
            </Button>
          </div>
        }
      >
        {activeDetailEntry ? (
          <div className="space-y-4 text-[length:var(--fs-table)]">
            <p className="text-foreground">{activeDetailEntry.summary}</p>

            {activeDetailEntry.linkedEquipmentIds &&
            activeDetailEntry.linkedEquipmentIds.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">ציוד משויך</h4>
                <div className="flex flex-wrap gap-1.5">
                  {activeDetailEntry.linkedEquipmentIds.map((eqId) => {
                    const eq = equipmentById.get(eqId);
                    return (
                      <Button
                        key={eqId}
                        asChild
                        variant="secondary"
                        size="xs"
                        onClick={() => setSelectedEntry(null)}
                      >
                        <Link to="/equipment/$id" params={{id: eqId}}>
                          <TechCode>{eqId}</TechCode>
                          {eq ? <span>· {eq.name}</span> : null}
                        </Link>
                      </Button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {(activeDetailEntry.parts ?? activeDetailEntry.partsNote) ? (
              <div className="rounded-[var(--radius-dropdown)] border border-border bg-secondary/50 p-3.5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Package className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                  <span>חלקי חילוף (parts)</span>
                </div>
                <p className="mt-1 text-[length:var(--fs-secondary)] text-foreground">
                  {activeDetailEntry.parts ?? activeDetailEntry.partsNote}
                </p>
              </div>
            ) : null}

            {activeDetailEntry.symptoms && activeDetailEntry.symptoms.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">סימפטומים מתועדים</h4>
                <ul className="list-disc space-y-1 ps-5 text-[length:var(--fs-secondary)] text-muted-foreground">
                  {activeDetailEntry.symptoms.map((symptom) => (
                    <li key={symptom}>{symptom}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {activeDetailEntry.possibleCauses && activeDetailEntry.possibleCauses.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">גורמים אפשריים</h4>
                <ul className="list-disc space-y-1 ps-5 text-[length:var(--fs-secondary)] text-muted-foreground">
                  {activeDetailEntry.possibleCauses.map((cause) => (
                    <li key={cause}>{cause}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {activeDetailEntry.diagnosticSteps && activeDetailEntry.diagnosticSteps.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">מידע ושלבי אבחון</h4>
                <ol className="list-decimal space-y-1 ps-5 text-[length:var(--fs-secondary)] text-muted-foreground">
                  {activeDetailEntry.diagnosticSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : null}

            {activeDetailEntry.resolutionInstructions &&
            activeDetailEntry.resolutionInstructions.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">הנחיות פתרון מאושרות (דוגמה)</h4>
                <ol className="list-decimal space-y-1 ps-5 text-[length:var(--fs-secondary)] text-muted-foreground">
                  {activeDetailEntry.resolutionInstructions.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : null}

            {activeDetailEntry.documentReferences &&
            activeDetailEntry.documentReferences.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">הפניות למסמכים טכניים</h4>
                <ul className="list-disc space-y-1 ps-5 text-[length:var(--fs-secondary)] text-muted-foreground">
                  {activeDetailEntry.documentReferences.map((ref) => (
                    <li key={ref}>{ref}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogLayout>

      {/* Create / Edit Knowledge Entry Dialog */}
      <DialogLayout
        open={formOpen}
        onOpenChange={setFormOpen}
        size="lg"
        title={
          editingEntry
            ? `עריכת רשומת ידע (${editingEntry.code})`
            : 'הוספת רשומה למאגר הידע'
        }
        description="תיעוד תקלות חוזרות, חלקי חילוף והפניות טכניות (תוכן דוגמה סינתטי בלבד — ללא נהלי יצרן בדויים)."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              ביטול
            </Button>
            <Button type="submit" form="knowledge-entry-form">
              {editingEntry ? 'שמירת שינויים' : 'שמירת רשומה'}
            </Button>
          </>
        }
      >
        <form id="knowledge-entry-form" onSubmit={handleSaveSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="סוג רשומה" htmlFor="knw-kind">
              <Select
                value={formKind}
                onValueChange={(v) => setFormKind(v as 'fault' | 'guide')}
              >
                <SelectTrigger id="knw-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fault">{KNOWLEDGE_KIND_LABELS.fault}</SelectItem>
                  <SelectItem value="guide">{KNOWLEDGE_KIND_LABELS.guide}</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="קוד שגיאה" htmlFor="knw-error-code">
              <Input
                id="knw-error-code"
                className="mech-code"
                value={formErrorCode}
                onChange={(e) => setFormErrorCode(e.target.value)}
                placeholder="לדוגמה: ERR-104"
              />
            </FormField>

            <FormField label="משפחת ציוד" htmlFor="knw-family">
              <Input
                id="knw-family"
                list="knw-family-list"
                value={formFamily}
                onChange={(e) => setFormFamily(e.target.value)}
                placeholder="לדוגמה: אוטוקלבים"
              />
              <datalist id="knw-family-list">
                {availableFamilies.map((fam) => (
                  <option key={fam} value={fam}>
                    {fam}
                  </option>
                ))}
              </datalist>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="כותרת" htmlFor="knw-title" required className="sm:col-span-2">
              <Input
                id="knw-title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="כותרת ברורה לתקלה או למדריך..."
              />
            </FormField>

            <FormField label="דגם קשור" htmlFor="knw-model">
              <Input
                id="knw-model"
                value={formModel}
                onChange={(e) => setFormModel(e.target.value)}
                placeholder="לדוגמה: DEMO-AIR-55"
              />
            </FormField>
          </div>

          <FormField label="תקציר ותיאור" htmlFor="knw-summary" required>
            <Textarea
              id="knw-summary"
              value={formSummary}
              onChange={(e) => setFormSummary(e.target.value)}
              placeholder="תיאור תמציתי של התקלה או הנוהל..."
            />
          </FormField>

          <FormField
            label="חלקי חילוף (parts)"
            htmlFor="knw-parts"
            hint="יוצג באופן בולט בכל תצוגה של הרשומה, בכרטיס הציוד ובחיפוש הגלובלי."
          >
            <Input
              id="knw-parts"
              value={formParts}
              onChange={(e) => setFormParts(e.target.value)}
              placeholder="לדוגמה: אטם דלת (מק״ט דוגמה G-415)"
            />
          </FormField>

          <div className="space-y-1.5">
            <div className="text-[length:var(--fs-secondary)] font-medium text-foreground">
              שיוך לפריטי ציוד ({formLinkedEqIds.length} נבחרו)
            </div>
            <div className="max-h-32 overflow-y-auto rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-2">
              <div className="flex flex-wrap gap-1.5">
                {activeEquipment.map((eq) => {
                  const selected = formLinkedEqIds.includes(eq.eqId);
                  return (
                    <Button
                      key={eq.eqId}
                      type="button"
                      size="xs"
                      variant={selected ? 'default' : 'secondary'}
                      onClick={() => toggleLinkedEquipment(eq.eqId)}
                    >
                      <TechCode>{eq.eqId}</TechCode>
                      <span className="max-w-[120px] truncate">{eq.name}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="סימפטומים (שורה לכל פריט)" htmlFor="knw-symptoms">
              <Textarea
                id="knw-symptoms"
                value={formSymptomsText}
                onChange={(e) => setFormSymptomsText(e.target.value)}
                placeholder="התרעת לחץ נמוך&#10;עצירה בתחילת מחזור"
              />
            </FormField>

            <FormField label="גורמים אפשריים (שורה לכל פריט)" htmlFor="knw-causes">
              <Textarea
                id="knw-causes"
                value={formCausesText}
                onChange={(e) => setFormCausesText(e.target.value)}
                placeholder="בלאי אטם&#10;חיישן לא מכויל"
              />
            </FormField>

            <FormField label="שלבי אבחון (שורה לכל שלב)" htmlFor="knw-steps">
              <Textarea
                id="knw-steps"
                value={formStepsText}
                onChange={(e) => setFormStepsText(e.target.value)}
                placeholder="בדיקת הזנת מתח&#10;אימות קריאת חיישן"
              />
            </FormField>

            <FormField label="הנחיות פתרון מאושרות (שורה לכל שלב)" htmlFor="knw-resolution">
              <Textarea
                id="knw-resolution"
                value={formResolutionText}
                onChange={(e) => setFormResolutionText(e.target.value)}
                placeholder="החלפת רכיב בלוי&#10;ביצוע בדיקת אימות ותיעוד"
              />
            </FormField>
          </div>

          <FormField label="הפניות למסמכים טכניים (שורה לכל הפניה)" htmlFor="knw-refs">
            <Textarea
              id="knw-refs"
              value={formDocRefsText}
              onChange={(e) => setFormDocRefsText(e.target.value)}
              placeholder="מסמך הדגמה DOC-DEMO-01 — סעיף אבחון"
            />
          </FormField>
        </form>
      </DialogLayout>
    </PageContainer>
  );
}
