import * as React from 'react';
import {Link, useRouterState} from '@tanstack/react-router';
import {
  Archive,
  ArchiveRestore,
  CloudOff,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import {DOCUMENT_CATEGORY_LABELS} from '@shared/constants/labels';
import {formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import {hasPermission} from '@shared/domain/permissions';
import {technicalDocumentFormSchema} from '@shared/schemas/documents';
import type {DocumentCategory, TechnicalDocumentRecord} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useContactsPreview,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useTechnicalDocuments,
} from '@/hooks/useMechanixData';
import {getMechanixDataService, resolveDataProviderMode} from '@/services/providerFactory';
import {documentStorageAdapter} from '@/services/documentStorage';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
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
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';

const ALL_CATEGORIES: readonly DocumentCategory[] = [
  'manual',
  'schematic',
  'safety_procedure',
  'calibration_cert',
  'service_report',
  'warranty',
  'other',
];

interface DocumentFormState {
  title: string;
  category: DocumentCategory;
  referenceCode: string;
  version: string;
  documentDateIso: string;
  description: string;
  linkedEquipmentIds: string[];
  linkedContactId: string;
  externalUrl: string;
  fileName: string;
}

function emptyFormState(defaultEqId?: string): DocumentFormState {
  return {
    title: '',
    category: 'manual',
    referenceCode: '',
    version: '1.0',
    documentDateIso: getTodayIso(),
    description: '',
    linkedEquipmentIds: defaultEqId && defaultEqId !== 'all' ? [defaultEqId] : [],
    linkedContactId: 'none',
    externalUrl: '',
    fileName: '',
  };
}

export function DocumentsPage() {
  const {activeUserId} = useTheme();
  const {currentUser} = useCatalogActor(activeUserId);

  const invalidateAll = useInvalidateDemoOperationalData();
  const searchStr = useRouterState({select: (s) => s.location.searchStr});

  const urlParams = React.useMemo(() => new URLSearchParams(searchStr), [searchStr]);
  const initialEqFilter = urlParams.get('eqId') ?? 'all';
  const highlightedDocId = urlParams.get('docId') ?? '';

  const [query, setQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [equipmentFilter, setEquipmentFilter] = React.useState<string>(initialEqFilter);
  const [supplierFilter, setSupplierFilter] = React.useState<string>('all');
  const [showArchived, setShowArchived] = React.useState(false);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingDoc, setEditingDoc] = React.useState<TechnicalDocumentRecord | null>(null);
  const [formState, setFormState] = React.useState<DocumentFormState>(() => emptyFormState());
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [storageNotice, setStorageNotice] = React.useState<string | null>(null);

  const {
    data: documents = [],
    isLoading,
    isError,
    refetch,
  } = useTechnicalDocuments({includeArchived: showArchived});
  const {data: equipment = []} = useEquipmentList();
  const {data: contacts = []} = useContactsPreview({includeArchived: false});

  const storageCapability = React.useMemo(() => documentStorageAdapter.getCapability(), []);

  const canCreateOrEdit = currentUser
    ? hasPermission(currentUser.role, 'execute_inspection')
    : false;
  const canArchiveOrRestore = currentUser
    ? hasPermission(currentUser.role, 'approve_corrective_closure')
    : false;

  const activeEquipment = React.useMemo(
    () =>
      equipment
        .filter((e) => e.status !== 'archived')
        .sort((a, b) => a.name.localeCompare(b.name, 'he')),
    [equipment],
  );

  const supplierContacts = React.useMemo(
    () =>
      contacts
        .filter((c) => !c.isArchived && c.kind !== 'department')
        .sort((a, b) => a.departmentOrVendor.localeCompare(b.departmentOrVendor, 'he')),
    [contacts],
  );

  const equipmentNameById = React.useMemo(
    () => new Map(equipment.map((e) => [e.eqId, e.name])),
    [equipment],
  );

  const filteredDocuments = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
      if (equipmentFilter !== 'all' && !(doc.linkedEquipmentIds ?? []).includes(equipmentFilter)) {
        return false;
      }
      if (supplierFilter !== 'all' && doc.linkedContactId !== supplierFilter) return false;
      if (q) {
        const hay = [
          doc.docId,
          doc.title,
          doc.referenceCode ?? '',
          doc.version,
          doc.description ?? '',
          doc.supplierName ?? '',
          doc.fileName ?? '',
          ...(doc.linkedEquipmentIds ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, categoryFilter, equipmentFilter, supplierFilter, query]);

  const openCreateDialog = () => {
    setEditingDoc(null);
    setFormState(emptyFormState(equipmentFilter));
    setFormError(null);
    setStorageNotice(null);
    setDialogOpen(true);
  };

  const openEditDialog = (doc: TechnicalDocumentRecord) => {
    setEditingDoc(doc);
    setFormState({
      title: doc.title,
      category: doc.category,
      referenceCode: doc.referenceCode ?? '',
      version: doc.version,
      documentDateIso: doc.documentDateIso,
      description: doc.description ?? '',
      linkedEquipmentIds: [...(doc.linkedEquipmentIds ?? [])],
      linkedContactId: doc.linkedContactId ?? 'none',
      externalUrl: doc.externalUrl ?? '',
      fileName: doc.fileName ?? '',
    });
    setFormError(null);
    setStorageNotice(null);
    setDialogOpen(true);
  };

  const toggleEquipmentSelection = (eqId: string) => {
    setFormState((prev) => {
      const exists = prev.linkedEquipmentIds.includes(eqId);
      return {
        ...prev,
        linkedEquipmentIds: exists
          ? prev.linkedEquipmentIds.filter((id) => id !== eqId)
          : [...prev.linkedEquipmentIds, eqId],
      };
    });
  };

  const handleBinaryFileAttempt = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const result = await documentStorageAdapter.uploadDocumentBinary({
      docId: editingDoc?.docId ?? 'NEW',
      file,
    });

    if (!result.ok) {
      // Honest refusal — never display fake upload success and never store binary in localStorage
      setStorageNotice(
        result.error ??
          'אחסון קבצים בינאריים אינו מחובר. שם הקובץ נשמר להפניה בלבד.',
      );
      setFormState((prev) => ({
        ...prev,
        fileName: prev.fileName || file.name,
      }));
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!currentUser) {
      setFormError('משתמש פעיל לא נמצא.');
      return;
    }

    if (resolveDataProviderMode() === 'api') {
      setFormError('מסמכים טכניים טרם חוברו לשרת במצב המחובר — הפעולה לא בוצעה והמסמך לא נשמר.');
      return;
    }

    const selectedSupplier = supplierContacts.find(
      (c) => c.contactId === formState.linkedContactId,
    );

    const parsed = technicalDocumentFormSchema.safeParse({
      title: formState.title,
      category: formState.category,
      referenceCode: formState.referenceCode,
      version: formState.version,
      documentDateIso: formState.documentDateIso,
      description: formState.description,
      linkedEquipmentIds: formState.linkedEquipmentIds,
      linkedContactId: formState.linkedContactId === 'none' ? '' : formState.linkedContactId,
      supplierName: selectedSupplier?.departmentOrVendor ?? '',
      externalUrl: formState.externalUrl,
      fileName: formState.fileName,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'נא לבדוק את שדות המסמך.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingDoc) {
        const res = await getMechanixDataService().updateTechnicalDocument(
          currentUser,
          editingDoc.docId,
          parsed.data,
        );
        if (!res.ok) {
          setFormError(res.error ?? 'עדכון המסמך נכשל.');
          return;
        }
        setStatusMessage(`פרטי המסמך ״${parsed.data.title}״ עודכנו.`);
      } else {
        const res = await getMechanixDataService().createTechnicalDocument(currentUser, parsed.data);
        if (!res.ok) {
          setFormError(res.error ?? 'שמירת המסמך נכשלה.');
          return;
        }
        setStatusMessage(`המסמך ״${parsed.data.title}״ נוסף למאגר המסמכים הטכניים.`);
      }

      invalidateAll(['documents', 'search']);
      setDialogOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleArchive = async (doc: TechnicalDocumentRecord) => {
    if (!currentUser) return;
    if (resolveDataProviderMode() === 'api') {
      setStatusMessage('מסמכים טכניים טרם חוברו לשרת במצב המחובר — פעולת הארכוב לא בוצעה.');
      return;
    }
    const res = await getMechanixDataService().setTechnicalDocumentArchived(
      currentUser,
      doc.docId,
      !doc.isArchived,
    );
    if (!res.ok) {
      setStatusMessage(res.error ?? 'פעולת הארכוב נכשלה.');
      return;
    }
    invalidateAll(['documents', 'search']);
    setStatusMessage(
      doc.isArchived
        ? `המסמך ״${doc.title}״ שוחזר מהארכיון.`
        : `המסמך ״${doc.title}״ הועבר לארכיון.`,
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
        <ErrorState title="טעינת מאגר המסמכים נכשלה" onRetry={() => void refetch()} />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="מסמכים טכניים ותיקי ציוד"
        description="ניהול מסמכי יצרן, סכמות, נהלים ואישורים המשויכים לציוד ולספקים."
        actions={
          canCreateOrEdit ? (
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>הוספת מסמך</span>
            </Button>
          ) : null
        }
      />

      {/* Honest R2 Storage Boundary Banner */}
      <Card className="border-border bg-secondary/40">
        <CardContent className="flex flex-wrap items-start gap-3 p-3.5 text-[length:var(--fs-secondary)]">
          <CloudOff
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-info-fg)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="font-semibold text-foreground">
              תשתית אחסון מוכנה ל־Cloudflare R2 (מצב מטא־דאטה מקומי)
            </div>
            <p className="text-[length:var(--fs-badge)] text-muted-foreground">
              {storageCapability.statusMessageHe}
            </p>
          </div>
          <Badge variant="info">
            {storageCapability.binaryUploadAvailable ? 'R2 מחובר' : 'מטא־דאטה בלבד'}
          </Badge>
        </CardContent>
      </Card>

      {statusMessage ? (
        <output className="block rounded-[var(--radius-nav)] border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-3.5 py-2.5 text-[length:var(--fs-secondary)] text-[var(--status-info-fg)]">
          {statusMessage}
        </output>
      ) : null}

      {/* Search & Filters */}
      <PageToolbar
        start={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-[240px]">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש כותרת, קוד הפניה, תיאור…"
                className="ps-9"
                aria-label="חיפוש מסמכים טכניים"
              />
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[180px]" aria-label="סינון לפי קטגוריית מסמך">
                <SelectValue placeholder="כל הקטגוריות" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">כל הקטגוריות</SelectItem>
                {ALL_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {DOCUMENT_CATEGORY_LABELS[cat]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={equipmentFilter} onValueChange={setEquipmentFilter}>
              <SelectTrigger className="w-[200px]" aria-label="סינון לפי ציוד">
                <SelectValue placeholder="כל הציוד" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">כל הציוד</SelectItem>
                {activeEquipment.map((eq) => (
                  <SelectItem key={eq.eqId} value={eq.eqId}>
                    {eq.name} ({eq.eqId})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={supplierFilter} onValueChange={setSupplierFilter}>
              <SelectTrigger className="w-[190px]" aria-label="סינון לפי ספק">
                <SelectValue placeholder="כל הספקים" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">כל הספקים</SelectItem>
                {supplierContacts.map((sup) => (
                  <SelectItem key={sup.contactId} value={sup.contactId}>
                    {sup.departmentOrVendor}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
        end={
          <Button
            type="button"
            variant={showArchived ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setShowArchived((prev) => !prev)}
          >
            <Archive className="h-4 w-4" strokeWidth={1.75} />
            <span>{showArchived ? 'הסתרת ארכיון' : 'הצגת ארכיון'}</span>
          </Button>
        }
      />

      {/* Documents List */}
      {filteredDocuments.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={FileText}
              title="לא נמצאו מסמכים טכניים בסינון הנוכחי"
              description="הוסיפו מסמך יצרן, סכמה חשמלית או נוהל תחזוקה ושייכו לציוד."
              action={
                canCreateOrEdit ? (
                  <Button type="button" size="sm" onClick={openCreateDialog}>
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>הוספת מסמך ראשון</span>
                  </Button>
                ) : undefined
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
          {filteredDocuments.map((doc) => {
            const isHighlighted = highlightedDocId === doc.docId;
            const linkedIds = doc.linkedEquipmentIds ?? [];
            return (
              <Card
                key={doc.docId}
                className={isHighlighted ? 'border-[var(--interactive-fg)]' : undefined}
              >
                <CardHeader className="border-b border-border pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info">{DOCUMENT_CATEGORY_LABELS[doc.category]}</Badge>
                        {doc.isArchived ? <Badge variant="neutral">בארכיון</Badge> : null}
                        <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                          {doc.docId}
                        </TechCode>
                      </div>
                      <CardTitle className="text-[length:var(--fs-card-title)]">{doc.title}</CardTitle>
                      <CardDescription>
                        מהדורה: <TechCode>{doc.version}</TechCode> · תאריך מסמך:{' '}
                        <TechCode>{formatDisplayDate(doc.documentDateIso)}</TechCode>
                        {doc.referenceCode ? (
                          <>
                            {' '}
                            · קוד הפניה: <TechCode>{doc.referenceCode}</TechCode>
                          </>
                        ) : null}
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canCreateOrEdit ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(doc)}
                          aria-label={`עריכת מסמך ${doc.title}`}
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.75} />
                          <span>עריכה</span>
                        </Button>
                      ) : null}
                      {canArchiveOrRestore ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleToggleArchive(doc)}
                        >
                          {doc.isArchived ? (
                            <>
                              <ArchiveRestore className="h-4 w-4" strokeWidth={1.75} />
                              <span>שחזור</span>
                            </>
                          ) : (
                            <>
                              <Archive className="h-4 w-4" strokeWidth={1.75} />
                              <span>ארכוב</span>
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-3.5 text-[length:var(--fs-secondary)]">
                  {doc.description ? <p className="text-foreground">{doc.description}</p> : null}

                  {/* Linked Equipment */}
                  <div className="space-y-1">
                    <div className="text-[length:var(--fs-badge)] font-medium text-muted-foreground">
                      ציוד משויך ({linkedIds.length})
                    </div>
                    {linkedIds.length === 0 ? (
                      <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                        מסמך כללי (ללא שיוך לציוד ספציפי)
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {linkedIds.map((eqId) => (
                          <Link
                            key={eqId}
                            to="/equipment/$id"
                            params={{id: eqId}}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-nav)] border border-border bg-secondary/60 px-2 py-0.5 text-[length:var(--fs-badge)] font-medium text-foreground transition-colors hover:bg-secondary"
                          >
                            <TechCode>{eqId}</TechCode>
                            {equipmentNameById.get(eqId) ? (
                              <span className="truncate max-w-[160px]">
                                · {equipmentNameById.get(eqId)}
                              </span>
                            ) : null}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Supplier & File / External Reference */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[length:var(--fs-badge)] text-muted-foreground">
                    <div className="space-y-0.5">
                      {doc.supplierName ? <div>ספק משויך: {doc.supplierName}</div> : null}
                      {doc.fileName ? (
                        <div>
                          קובץ: <TechCode>{doc.fileName}</TechCode>
                        </div>
                      ) : null}
                    </div>

                    {doc.externalUrl ? (
                      <a
                        href={doc.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--interactive-fg)] hover:underline"
                      >
                        <span>פתיחת קישור טכני</span>
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </a>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Document Metadata Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingDoc ? 'עריכת פרטי מסמך טכני' : 'הוספת מסמך טכני חדש'}
            </DialogTitle>
            <DialogDescription>
              שמירת פרטי מסמך, מהדורה וקישור חיצוני.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            {formError ? (
              <div
                role="alert"
                className="rounded-[var(--radius-nav)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-[length:var(--fs-secondary)] text-[var(--status-error-fg)]"
              >
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="doc-title" className="text-[length:var(--fs-badge)] font-medium">
                  כותרת המסמך *
                </label>
                <Input
                  id="doc-title"
                  value={formState.title}
                  onChange={(e) => setFormState((s) => ({...s, title: e.target.value}))}
                  placeholder="לדוגמה: מדריך שירות יצרן — משאבת חיטוי"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-category" className="text-[length:var(--fs-badge)] font-medium">
                  קטגוריה *
                </label>
                <Select
                  value={formState.category}
                  onValueChange={(v) =>
                    setFormState((s) => ({...s, category: v as DocumentCategory}))
                  }
                >
                  <SelectTrigger id="doc-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {DOCUMENT_CATEGORY_LABELS[cat]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-ref" className="text-[length:var(--fs-badge)] font-medium">
                  קוד הפניה טכני
                </label>
                <Input
                  id="doc-ref"
                  value={formState.referenceCode}
                  onChange={(e) => setFormState((s) => ({...s, referenceCode: e.target.value}))}
                  placeholder="לדוגמה: MAN-AC-2026"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-version" className="text-[length:var(--fs-badge)] font-medium">
                  מהדורה *
                </label>
                <Input
                  id="doc-version"
                  value={formState.version}
                  onChange={(e) => setFormState((s) => ({...s, version: e.target.value}))}
                  placeholder="1.0 / Rev B"
                  dir="ltr"
                  required
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-date" className="text-[length:var(--fs-badge)] font-medium">
                  תאריך מסמך *
                </label>
                <Input
                  id="doc-date"
                  type="date"
                  value={formState.documentDateIso}
                  onChange={(e) => setFormState((s) => ({...s, documentDateIso: e.target.value}))}
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="doc-desc" className="text-[length:var(--fs-badge)] font-medium">
                תיאור ותכולה
              </label>
              <Textarea
                id="doc-desc"
                rows={3}
                value={formState.description}
                onChange={(e) => setFormState((s) => ({...s, description: e.target.value}))}
                placeholder="תיאור תכולת המסמך, דגשים טכניים או פרקים רלוונטיים…"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="doc-supplier" className="text-[length:var(--fs-badge)] font-medium">
                  ספק משויך
                </label>
                <Select
                  value={formState.linkedContactId}
                  onValueChange={(v) => setFormState((s) => ({...s, linkedContactId: v}))}
                >
                  <SelectTrigger id="doc-supplier">
                    <SelectValue placeholder="ללא ספק" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">ללא שיוך לספק</SelectItem>
                    {supplierContacts.map((sup) => (
                      <SelectItem key={sup.contactId} value={sup.contactId}>
                        {sup.departmentOrVendor} ({sup.name})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-filename" className="text-[length:var(--fs-badge)] font-medium">
                  שם קובץ להפניה
                </label>
                <Input
                  id="doc-filename"
                  value={formState.fileName}
                  onChange={(e) => setFormState((s) => ({...s, fileName: e.target.value}))}
                  placeholder="manual-ac-or-01.pdf"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="doc-url" className="text-[length:var(--fs-badge)] font-medium">
                קישור חיצוני למסמך (אופציונלי, http/https)
              </label>
              <Input
                id="doc-url"
                type="url"
                value={formState.externalUrl}
                onChange={(e) => setFormState((s) => ({...s, externalUrl: e.target.value}))}
                placeholder="https://example.org/manual.pdf"
                dir="ltr"
              />
            </div>

            {/* R2 Upload Boundary Control */}
            <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/35 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[length:var(--fs-badge)] font-medium text-foreground">
                  צירוף קובץ
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-nav)] border border-border bg-background px-2.5 py-1 text-[length:var(--fs-badge)] font-medium hover:bg-secondary">
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>בחירת קובץ</span>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => void handleBinaryFileAttempt(e)}
                  />
                </label>
              </div>
              {storageNotice ? (
                <p
                  role="alert"
                  className="text-[length:var(--fs-badge)] text-[var(--status-warning-fg)]"
                >
                  {storageNotice}
                </p>
              ) : (
                <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                  נשמרת הפניה לשם הקובץ בלבד.
                </p>
              )}
            </div>

            {/* Equipment multi-association */}
            <div className="space-y-1.5">
              <div className="text-[length:var(--fs-badge)] font-medium">
                שיוך לציוד ({formState.linkedEquipmentIds.length} נבחרו)
              </div>
              <div className="max-h-36 overflow-y-auto rounded-[var(--radius-nav)] border border-border p-2 space-y-1">
                {activeEquipment.map((eq) => {
                  const checked = formState.linkedEquipmentIds.includes(eq.eqId);
                  return (
                    <label
                      key={eq.eqId}
                      className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[length:var(--fs-badge)] hover:bg-secondary/60"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEquipmentSelection(eq.eqId)}
                      />
                      <TechCode>{eq.eqId}</TechCode>
                      <span className="truncate">{eq.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDialogOpen(false)}
              >
                ביטול
              </Button>
              <Button type="submit" size="sm" disabled={isSaving}>
                {isSaving ? 'שומר…' : editingDoc ? 'שמירת שינויים' : 'שמירת מסמך'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
