import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import {Link, useNavigate, useSearch} from '@tanstack/react-router';
import {Controller, useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {getTodayIso, formatDisplayDate} from '@shared/domain/clock';
import {evaluateInspectionCompletion} from '@shared/domain/inspectionRules';
import {hasPermission} from '@shared/domain/permissions';
import {
  FREQUENCY_LABELS,
  INSPECTION_RESULT_LABELS,
  SCHEDULING_POLICY_LABELS,
  SIGNATURE_STATUS_LABELS,
} from '@shared/constants/labels';
import {
  inspectionPreviewFormSchema,
  type InspectionPreviewFormValues,
} from '@shared/schemas/inspection';
import type {
  InspectionItemValue,
  InspectionResult,
  InspectionTemplate,
  SignatureStatus,
  SignedInspectionLogEntry,
} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useDemoInspectionTemplates,
  useEquipmentFamilies,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
  useSignedInspections,
} from '@/hooks/useDemoData';
import {
  demoInspectionDraftRepository,
  type InspectionDraftSnapshot,
} from '@/services/demoInspectionDraftRepository';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {ActionBar} from '@/components/common/ActionBar';
import {DialogLayout} from '@/components/common/DialogLayout';
import {PageToolbar} from '@/components/common/PageToolbar';
import {EmptyState} from '@/components/feedback/EmptyState';
import {
  EquipmentStatusBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {FormField, FormLayout, FormSection} from '@/components/forms/FormLayout';
import {Combobox} from '@/components/ui/combobox';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Separator} from '@/components/ui/separator';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {cn} from '@/lib/utils';
import {InspectionTemplateDialog} from './InspectionTemplateDialog';
import {InspectionReportDialog} from './InspectionReportDialog';

interface CompletedPreviewRecord {
  readonly eqId: string;
  readonly eqName: string;
  readonly equipmentStatusUnchanged: string;
  readonly inspectionDate: string;
  readonly technicianName: string;
  readonly signatureName: string;
  readonly result: InspectionResult;
  readonly signatureStatus: SignatureStatus;
  readonly failedItemsCount: number;
  readonly opensCorrectiveAction: boolean;
  readonly signedEntry: SignedInspectionLogEntry;
}

const ITEM_CHOICES: readonly {
  readonly value: Exclude<InspectionItemValue, ''>;
  readonly label: string;
  readonly activeClass: string;
}[] = [
  {
    value: 'pass',
    label: 'תקין',
    activeClass:
      'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
  },
  {
    value: 'fail',
    label: 'ליקוי',
    activeClass:
      'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]',
  },
  {
    value: 'na',
    label: 'לא רלוונטי',
    activeClass:
      'border-[var(--status-archived-border)] bg-[var(--status-archived-bg)] text-[var(--status-archived-fg)]',
  },
];

export function InspectionPreviewPage() {
  const navigate = useNavigate();
  const search = useSearch({strict: false}) as {
    eqId?: string;
    schedId?: string;
    tab?: string;
    inspectionId?: string;
    freq?: 'monthly' | 'quarterly' | 'annual';
  };
  const freqFilter = search.freq;
  const {activeUserId} = useTheme();
  const {currentUser} = useCatalogActor(activeUserId);
  const {
    data: equipmentList = [],
    isSuccess: equipmentLoaded,
    isLoading: equipmentLoading,
    isError: equipmentError,
  } = useEquipmentList();
  const {data: families = []} = useEquipmentFamilies();
  const {data: activeSchedules = []} = useMaintenanceSchedules({includeArchived: false});
  const {
    data: templates = [],
    isSuccess: templatesLoaded,
    isLoading: templatesLoading,
    isError: templatesError,
  } = useDemoInspectionTemplates({includeArchived: false});
  const {data: allTemplates = []} = useDemoInspectionTemplates({includeArchived: true});
  const {data: signedInspections = []} = useSignedInspections();

  const invalidateDemoData = useInvalidateDemoOperationalData();
  const isAdmin = currentUser ? hasPermission(currentUser.role, 'manage_users_and_base_data') : false;

  const [activeTab, setActiveTab] = React.useState<'execute' | 'history' | 'templates'>(() => {
    if (search.tab === 'history' || search.tab === 'templates') return search.tab;
    return 'execute';
  });
  const [selectedSchedOverride, setSelectedSchedOverride] = React.useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = React.useState('');
  const [historyEqFilter, setHistoryEqFilter] = React.useState('all');
  const [historyResultFilter, setHistoryResultFilter] = React.useState<
    'all' | 'passed' | 'passed_with_issues'
  >('all');
  const [showArchivedTemplates, setShowArchivedTemplates] = React.useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState<InspectionTemplate | null>(null);
  const [selectedReportEntry, setSelectedReportEntry] =
    React.useState<SignedInspectionLogEntry | null>(null);
  const [dismissedUrlInspectionId, setDismissedUrlInspectionId] = React.useState<string | null>(
    null,
  );

  type PendingTransition =
    | {readonly type: 'equipment'; readonly nextEqId: string}
    | {readonly type: 'template'; readonly nextTemplateId: string}
    | {readonly type: 'restore'; readonly draft: InspectionDraftSnapshot}
    | {readonly type: 'url-equipment'; readonly nextEqId: string};

  const [selectedTemplateId, setSelectedTemplateId] = React.useState('demo-tpl-single');
  const [draftRevision, setDraftRevision] = React.useState(0);
  const [draftSavedAt, setDraftSavedAt] = React.useState<string | null>(null);
  const [completedRecord, setCompletedRecord] = React.useState<CompletedPreviewRecord | null>(null);
  const [signatureInvalidated, setSignatureInvalidated] = React.useState(false);
  const [signedSnapshot, setSignedSnapshot] = React.useState<string | null>(null);
  const [lastSavedSnapshot, setLastSavedSnapshot] = React.useState<string | null>(null);
  const [pendingTransition, setPendingTransition] = React.useState<PendingTransition | null>(null);
  const [restoreError, setRestoreError] = React.useState<{
    readonly draftKey: string;
    readonly message: string;
  } | null>(null);
  const lastSyncedUrlEqIdRef = React.useRef<string>('');

  const savedDrafts = React.useMemo(() => {
    void draftRevision;
    return demoInspectionDraftRepository.listDrafts(activeUserId);
  }, [activeUserId, draftRevision]);

  const activeTemplate = React.useMemo(
    () => templates.find((t) => t.templateId === selectedTemplateId) ?? templates[0],
    [templates, selectedTemplateId],
  );

  const deepLinkedReportEntry = React.useMemo(() => {
    if (!search.inspectionId || dismissedUrlInspectionId === search.inspectionId) return null;
    return signedInspections.find((entry) => entry.inspectionId === search.inspectionId) ?? null;
  }, [search.inspectionId, dismissedUrlInspectionId, signedInspections]);

  const activeReportEntry = selectedReportEntry ?? deepLinkedReportEntry;

  const defaultEqId = React.useMemo(() => {
    if (search.eqId && equipmentList.some((e) => e.eqId === search.eqId)) {
      return search.eqId;
    }
    return '';
  }, [search.eqId, equipmentList]);

  const form = useForm<InspectionPreviewFormValues>({
    resolver: zodResolver(inspectionPreviewFormSchema),
    defaultValues: {
      eqId: defaultEqId,
      inspectionDate: getTodayIso(),
      technicianName: currentUser?.fullName ?? 'טכנאי הדגמה',
      items: (activeTemplate?.items ?? []).map((item) => ({
        index: item.index,
        value: '',
        note: '',
      })),
      generalNotes: '',
      // Signature confirmation MUST begin unsigned; technician identity never implies signature.
      signatureName: '',
    },
  });

  const refreshDrafts = React.useCallback(() => {
    setDraftRevision((prev) => prev + 1);
  }, []);

  const invalidateSignatureIfNeeded = React.useCallback(() => {
    setCompletedRecord((prev) => {
      if (prev) {
        setSignatureInvalidated(true);
        setSignedSnapshot(null);
        return null;
      }
      return prev;
    });
  }, []);

  const buildContentSnapshot = React.useCallback(
    (values: InspectionPreviewFormValues, templateId: string) => {
      const targetTemplate = templates.find((t) => t.templateId === templateId) ?? activeTemplate;
      return JSON.stringify({
        eqId: values.eqId ?? '',
        templateId,
        inspectionDate: values.inspectionDate ?? '',
        technicianName: values.technicianName ?? '',
        generalNotes: values.generalNotes ?? '',
        items: (targetTemplate?.items ?? []).map((item, idx) => ({
          index: item.index,
          value: values.items?.[idx]?.value ?? '',
          note: values.items?.[idx]?.note ?? '',
        })),
      });
    },
    [templates, activeTemplate],
  );

  const hasMeaningfulUnsavedChanges = React.useCallback(() => {
    const values = form.getValues();
    const hasItemAnswerOrNote = (values.items ?? []).some(
      (item) => (item?.value ?? '') !== '' || (item?.note ?? '').trim().length > 0,
    );
    const hasGeneralNotes = (values.generalNotes ?? '').trim().length > 0;
    const hasSignature = (values.signatureName ?? '').trim().length > 0;
    const defaultTechName = currentUser?.fullName ?? 'טכנאי הדגמה';
    const defaultDate = getTodayIso();
    const hasTechnicianChange =
      (values.technicianName ?? '').trim() !== defaultTechName.trim();
    const hasDateChange = (values.inspectionDate ?? '') !== defaultDate;
    const hasAnyContent =
      hasItemAnswerOrNote ||
      hasGeneralNotes ||
      hasSignature ||
      hasTechnicianChange ||
      hasDateChange ||
      completedRecord !== null;

    // Clearing the final saved field is also an edit.
    if (lastSavedSnapshot && activeTemplate) {
      const currentSnapshot = buildContentSnapshot(values, activeTemplate.templateId);
      return currentSnapshot !== lastSavedSnapshot || hasSignature || completedRecord !== null;
    }
    return hasAnyContent;
  }, [form, currentUser, completedRecord, lastSavedSnapshot, activeTemplate, buildContentSnapshot]);

  // Populate initial item indices and empty defaults once templates load asynchronously
  React.useEffect(() => {
    if (!activeTemplate) return;
    const currentItems = form.getValues('items') ?? [];
    const needsSync =
      currentItems.length !== activeTemplate.items.length ||
      activeTemplate.items.some((_tplItem, idx) => typeof currentItems[idx]?.index !== 'number');
    if (needsSync) {
      form.setValue(
        'items',
        activeTemplate.items.map((tplItem, idx) => ({
          index: tplItem.index,
          value: currentItems[idx]?.value ?? '',
          note: currentItems[idx]?.note ?? '',
        })),
      );
    }
  }, [activeTemplate, form]);

  const watchedEqId = useWatch({control: form.control, name: 'eqId'});
  const watchedItems = useWatch({control: form.control, name: 'items'});
  const watchedGeneralNotes = useWatch({control: form.control, name: 'generalNotes'});
  const watchedSignature = useWatch({control: form.control, name: 'signatureName'}) ?? '';

  // Invalidate prior demonstration signature when any relevant field changes after signing
  React.useEffect(() => {
    if (!completedRecord || !signedSnapshot) return;
    const unsubscribe = form.subscribe({
      formState: {values: true},
      callback: ({values}) => {
        const currentSnapshot = JSON.stringify({
          eqId: values.eqId ?? '',
          inspectionDate: values.inspectionDate ?? '',
          technicianName: values.technicianName ?? '',
          signatureName: (values.signatureName ?? '').trim(),
          generalNotes: values.generalNotes ?? '',
          items: (activeTemplate?.items ?? []).map((item, idx) => ({
            index: item.index,
            value: values.items?.[idx]?.value ?? '',
            note: values.items?.[idx]?.note ?? '',
          })),
        });
        if (currentSnapshot !== signedSnapshot) {
          invalidateSignatureIfNeeded();
        }
      },
    });
    return () => unsubscribe();
  }, [completedRecord, signedSnapshot, form, activeTemplate, invalidateSignatureIfNeeded]);

  const selectedEquipment = React.useMemo(
    () => equipmentList.find((e) => e.eqId === watchedEqId) ?? null,
    [equipmentList, watchedEqId],
  );

  const equipmentSchedules = React.useMemo(
    () => (watchedEqId ? activeSchedules.filter((s) => s.eqId === watchedEqId) : []),
    [activeSchedules, watchedEqId],
  );

  const linkedSchedule = React.useMemo(() => {
    if (!watchedEqId) return null;
    if (selectedSchedOverride === 'none') return null;
    if (selectedSchedOverride) {
      const explicit = equipmentSchedules.find((s) => s.schedId === selectedSchedOverride);
      if (explicit) return explicit;
    }
    if (search.schedId) {
      const exact = equipmentSchedules.find((s) => s.schedId === search.schedId);
      if (exact) return exact;
    }
    return equipmentSchedules[0] ?? null;
  }, [equipmentSchedules, search.schedId, selectedSchedOverride, watchedEqId]);

  const normalizedWatchedItems = React.useMemo(() => {
    if (!activeTemplate) return [];
    return activeTemplate.items.map((item, idx) => ({
      index: item.index,
      value: watchedItems?.[idx]?.value ?? '',
      note: watchedItems?.[idx]?.note ?? '',
    }));
  }, [activeTemplate, watchedItems]);

  const evaluation = React.useMemo(() => {
    if (!activeTemplate) return null;
    return evaluateInspectionCompletion(activeTemplate, normalizedWatchedItems);
  }, [activeTemplate, normalizedWatchedItems]);

  const equipmentOptions = React.useMemo(
    () =>
      equipmentList
        .filter((eq) => eq.status !== 'archived')
        .map((eq) => ({
          value: eq.eqId,
          label: eq.name,
          meta: `${eq.eqId} · ${eq.location.department}`,
        })),
    [equipmentList],
  );

  const clearFormForTarget = React.useCallback(
    (nextEqId: string, targetTemplateId: string) => {
      const targetTemplate = templates.find((t) => t.templateId === targetTemplateId) ?? activeTemplate;
      form.reset({
        eqId: nextEqId,
        inspectionDate: getTodayIso(),
        technicianName: currentUser?.fullName ?? 'טכנאי הדגמה',
        items: (targetTemplate?.items ?? []).map((item) => ({
          index: item.index,
          value: '',
          note: '',
        })),
        generalNotes: '',
        signatureName: '',
      });
      setCompletedRecord(null);
      setSignedSnapshot(null);
      setSignatureInvalidated(false);
      setDraftSavedAt(null);
      setLastSavedSnapshot(null);
      setSelectedSchedOverride(null);
    },
    [templates, activeTemplate, form, currentUser],
  );

  const syncUrlEqId = React.useCallback(
    (nextEqId: string, replace = false) => {
      lastSyncedUrlEqIdRef.current = nextEqId;
      void navigate({
        to: '/inspections',
        search: nextEqId ? {eqId: nextEqId} : {},
        replace,
      });
    },
    [navigate],
  );

  const validateDraftReferences = React.useCallback(
    (draft: InspectionDraftSnapshot) => {
      if (equipmentError) {
        return {
          ok: false as const,
          reason: 'לא ניתן לשחזר טיוטה: טעינת קטלוג הציוד נכשלה.',
        };
      }
      if (!equipmentLoaded || equipmentLoading) {
        return {
          ok: false as const,
          reason: 'לא ניתן לשחזר טיוטה לפני סיום טעינת קטלוג הציוד.',
        };
      }
      if (templatesError) {
        return {
          ok: false as const,
          reason: 'לא ניתן לשחזר טיוטה: טעינת תבניות הביקורת נכשלה.',
        };
      }
      if (!templatesLoaded || templatesLoading) {
        return {
          ok: false as const,
          reason: 'לא ניתן לשחזר טיוטה לפני סיום טעינת תבניות הביקורת.',
        };
      }
      const targetTemplate = templates.find((t) => t.templateId === draft.templateId);
      if (!targetTemplate) {
        return {
          ok: false as const,
          reason: `לא ניתן לשחזר טיוטה: התבנית המקורית (${draft.templateId}) אינה קיימת במערכת.`,
        };
      }
      if (draft.eqId.trim().length > 0 && !equipmentList.some((e) => e.eqId === draft.eqId)) {
        return {
          ok: false as const,
          reason: `לא ניתן לשחזר טיוטה: הציוד המשויך (${draft.eqId}) אינו קיים בקטלוג.`,
        };
      }
      return {ok: true as const, targetTemplate};
    },
    [
      equipmentError,
      equipmentLoaded,
      equipmentLoading,
      equipmentList,
      templatesError,
      templatesLoaded,
      templatesLoading,
      templates,
    ],
  );

  const applyTransition = React.useCallback(
    (transition: PendingTransition) => {
      if (transition.type === 'equipment') {
        clearFormForTarget(transition.nextEqId, selectedTemplateId);
        syncUrlEqId(transition.nextEqId, false);
        return;
      }

      if (transition.type === 'url-equipment') {
        clearFormForTarget(transition.nextEqId, selectedTemplateId);
        lastSyncedUrlEqIdRef.current = transition.nextEqId;
        return;
      }

      if (transition.type === 'template') {
        setSelectedTemplateId(transition.nextTemplateId);
        clearFormForTarget(form.getValues('eqId'), transition.nextTemplateId);
        return;
      }

      if (transition.type === 'restore') {
        const {draft} = transition;
        const validation = validateDraftReferences(draft);
        if (!validation.ok) {
          setRestoreError({draftKey: draft.draftKey, message: validation.reason});
          toast.error(validation.reason);
          return;
        }
        const {targetTemplate} = validation;
        setRestoreError(null);
        setSelectedTemplateId(targetTemplate.templateId);
        const answerByIndex = new Map(draft.items.map((item) => [item.index, item]));
        const restoredItems = targetTemplate.items.map((item) => {
          const saved = answerByIndex.get(item.index);
          return {
            index: item.index,
            value: saved?.value ?? '',
            note: saved?.note ?? '',
          };
        });
        const nextValues: InspectionPreviewFormValues = {
          eqId: draft.eqId,
          inspectionDate: draft.inspectionDate,
          technicianName: draft.technicianName,
          items: restoredItems,
          generalNotes: draft.generalNotes,
          // Restoring a draft never restores a signed state.
          signatureName: '',
        };
        form.reset(nextValues);
        setCompletedRecord(null);
        setSignedSnapshot(null);
        setSignatureInvalidated(false);
        setDraftSavedAt(draft.savedAtIso);
        setLastSavedSnapshot(buildContentSnapshot(nextValues, targetTemplate.templateId));
        if (draft.eqId !== search.eqId) {
          syncUrlEqId(draft.eqId, false);
        } else {
          lastSyncedUrlEqIdRef.current = draft.eqId;
        }
        toast.success('טיוטת ההדגמה שוחזרה. החתימה נשארת לא חתומה עד לאישור מפורש.');
      }
    },
    [
      clearFormForTarget,
      selectedTemplateId,
      syncUrlEqId,
      form,
      validateDraftReferences,
      buildContentSnapshot,
      search.eqId,
    ],
  );

  const requestTransition = React.useCallback(
    (transition: PendingTransition) => {
      if (transition.type === 'equipment') {
        const prevEqId = form.getValues('eqId');
        if (prevEqId === transition.nextEqId) return;
        if (!prevEqId && !hasMeaningfulUnsavedChanges()) {
          form.setValue('eqId', transition.nextEqId, {shouldDirty: true, shouldValidate: true});
          syncUrlEqId(transition.nextEqId, false);
          return;
        }
      }
      if (transition.type === 'template' && transition.nextTemplateId === selectedTemplateId) {
        return;
      }

      if (hasMeaningfulUnsavedChanges()) {
        setPendingTransition(transition);
        return;
      }

      applyTransition(transition);
    },
    [form, selectedTemplateId, hasMeaningfulUnsavedChanges, applyTransition, syncUrlEqId],
  );

  // Sync URL-driven eqId changes (direct navigation / back / forward) through the exact same transition guard
  const prevDefaultEqIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const isInitialMount = prevDefaultEqIdRef.current === null;
    const urlChanged = !isInitialMount && prevDefaultEqIdRef.current !== defaultEqId;
    prevDefaultEqIdRef.current = defaultEqId;

    if (isInitialMount) {
      if (defaultEqId && !form.getValues('eqId')) {
        form.setValue('eqId', defaultEqId);
      }
      lastSyncedUrlEqIdRef.current = defaultEqId;
      return;
    }

    if (!urlChanged || defaultEqId === lastSyncedUrlEqIdRef.current) return;
    const currentEqId = form.getValues('eqId');
    if (!currentEqId) {
      if (defaultEqId) {
        form.setValue('eqId', defaultEqId);
      }
      lastSyncedUrlEqIdRef.current = defaultEqId;
      return;
    }
    if (currentEqId !== defaultEqId) {
      // External URL navigation (back/forward or deep link): run guarded transition cleanly outside synchronous effect commit.
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          requestTransition({type: 'url-equipment', nextEqId: defaultEqId});
        }
      });
      return () => {
        cancelled = true;
      };
    }
    lastSyncedUrlEqIdRef.current = defaultEqId;
  }, [defaultEqId, form, requestTransition]);

  const handleSelectTemplate = (nextTemplateId: string) => {
    requestTransition({type: 'template', nextTemplateId});
  };

  const handleEquipmentChange = (nextEqId: string) => {
    requestTransition({type: 'equipment', nextEqId});
  };

  const saveCurrentDraft = React.useCallback(() => {
    if (!activeTemplate) {
      toast.error('לא נבחרה תבנית ביקורת לשמירת טיוטה.');
      return {ok: false as const};
    }
    const values = form.getValues();
    const saveResult = demoInspectionDraftRepository.saveDraft({
      userId: activeUserId,
      eqId: values.eqId,
      templateId: activeTemplate.templateId,
      inspectionDate: values.inspectionDate,
      technicianName: values.technicianName,
      items: activeTemplate.items.map((tplItem, idx) => ({
        index: tplItem.index,
        value: values.items?.[idx]?.value ?? '',
        note: values.items?.[idx]?.note ?? '',
      })),
      generalNotes: values.generalNotes,
    });

    if (!saveResult.ok) {
      toast.error(saveResult.error);
      return saveResult;
    }

    setDraftSavedAt(saveResult.draft.savedAtIso);
    setLastSavedSnapshot(buildContentSnapshot(values, activeTemplate.templateId));
    refreshDrafts();
    toast.success('טיוטת הדגמה נשמרה במאגר הטיוטות המבודד (ללא כתיבה לאחסון הייצור).');
    return saveResult;
  }, [activeTemplate, activeUserId, form, refreshDrafts, buildContentSnapshot]);

  const handleSaveDraft = () => {
    saveCurrentDraft();
  };

  const handleRestoreDraft = (draft: InspectionDraftSnapshot) => {
    const validation = validateDraftReferences(draft);
    if (!validation.ok) {
      setRestoreError({draftKey: draft.draftKey, message: validation.reason});
      toast.error(validation.reason);
      return;
    }
    setRestoreError(null);
    requestTransition({type: 'restore', draft});
  };

  const handleConfirmSaveAndContinue = () => {
    if (!pendingTransition) return;
    const result = saveCurrentDraft();
    if (!result.ok) {
      // Do NOT switch equipment or discard unsaved form if draft saving failed.
      return;
    }
    const target = pendingTransition;
    setPendingTransition(null);
    applyTransition(target);
  };

  const handleConfirmDiscardAndContinue = () => {
    if (!pendingTransition) return;
    const target = pendingTransition;
    setPendingTransition(null);
    applyTransition(target);
  };

  const handleCancelTransition = () => {
    if (pendingTransition?.type === 'url-equipment') {
      const currentEqId = form.getValues('eqId');
      syncUrlEqId(currentEqId, true);
    }
    setPendingTransition(null);
  };

  const handleDeleteDraft = (draft: InspectionDraftSnapshot) => {
    const removed = demoInspectionDraftRepository.deleteDraft(
      draft.userId,
      draft.templateId,
      draft.eqId,
    );
    if (!removed) {
      toast.error('לא ניתן למחוק את טיוטת ההדגמה.');
      return;
    }
    refreshDrafts();
    setRestoreError((prev) => (prev?.draftKey === draft.draftKey ? null : prev));
    if (draft.eqId === watchedEqId && draft.templateId === activeTemplate?.templateId) {
      setLastSavedSnapshot(null);
      setDraftSavedAt(null);
    }
    toast.info('טיוטת ההדגמה הוסרה.');
  };

  const handleCompleteSubmit = form.handleSubmit(async (values) => {
    if (!activeTemplate || !evaluation) return;

    if (!equipmentLoaded || equipmentLoading || equipmentError) {
      toast.error('לא ניתן להשלים ביקורת לפני סיום טעינת קטלוג הציוד.');
      return;
    }

    const eq = equipmentList.find((e) => e.eqId === values.eqId);
    if (!eq) {
      const message = 'הציוד שנבחר אינו קיים בקטלוג. יש לבחור ציוד תקין.';
      form.setError('eqId', {message});
      toast.error(message);
      return;
    }

    if (!evaluation.canComplete || !evaluation.result) {
      toast.error(evaluation.blockingReasons[0] ?? 'לא ניתן להשלים את הטופס');
      return;
    }

    if (!values.signatureName.trim()) {
      form.setError('signatureName', {message: 'נדרשת חתימה מפורשת להשלמת תצוגת הביקורת'});
      return;
    }

    const failedNotes = activeTemplate.items
      .map((item, idx) => {
        const answer = values.items?.[idx];
        if (answer?.value === 'fail') {
          const note = answer.note?.trim();
          return note ? `${item.label}: ${note}` : item.label;
        }
        return null;
      })
      .filter((entry): entry is string => Boolean(entry));

    const itemsSnapshot = activeTemplate.items.map((item, idx) => {
      const answer = values.items?.[idx];
      const val = (answer?.value || 'na') as 'pass' | 'fail' | 'na';
      return {
        index: item.index,
        section: item.section,
        label: item.label,
        isMandatory: item.isMandatory,
        isCritical: item.isCritical,
        value: val,
        note: answer?.note?.trim() || undefined,
      };
    });

    const submitResult = await getMechanixDataService().submitSignedInspection({
      eqId: eq.eqId,
      eqName: eq.name,
      locationLabel: [eq.location.building, eq.location.department].filter(Boolean).join(' · '),
      templateId: activeTemplate.templateId,
      schedId: linkedSchedule?.schedId,
      inspectionDate: values.inspectionDate,
      technicianName: values.technicianName,
      signatureName: values.signatureName.trim(),
      result: evaluation.result,
      failedItemsCount: evaluation.failedIndices.length,
      failedSummary: failedNotes.join(' | '),
      generalNotes: values.generalNotes?.trim() || undefined,
      itemsSnapshot,
    });

    if (!submitResult.ok) {
      toast.error(submitResult.error);
      return;
    }

    invalidateDemoData();

    setSignedSnapshot(
      JSON.stringify({
        eqId: values.eqId,
        inspectionDate: values.inspectionDate,
        technicianName: values.technicianName,
        signatureName: values.signatureName.trim(),
        generalNotes: values.generalNotes,
        items: activeTemplate.items.map((item, idx) => ({
          index: item.index,
          value: values.items?.[idx]?.value ?? '',
          note: values.items?.[idx]?.note ?? '',
        })),
      }),
    );
    setSignatureInvalidated(false);
    setCompletedRecord({
      eqId: eq.eqId,
      eqName: eq.name,
      equipmentStatusUnchanged: eq.status,
      inspectionDate: values.inspectionDate,
      technicianName: values.technicianName,
      signatureName: values.signatureName.trim(),
      result: evaluation.result,
      signatureStatus: 'signed_and_filed',
      failedItemsCount: evaluation.failedIndices.length,
      opensCorrectiveAction: evaluation.requiresCorrectiveAction,
      signedEntry: submitResult.data,
    });

    toast.success('תצוגת השלמת ביקורת נחתמה והושלמה (מצב הדגמה בלבד).');
  });

  // Invalidate prior signature whenever checklist items or general notes change
  const markFormEdited = React.useCallback(() => {
    if (completedRecord) {
      invalidateSignatureIfNeeded();
    }
  }, [completedRecord, invalidateSignatureIfNeeded]);

  void watchedGeneralNotes;

  const filteredHistory = React.useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return signedInspections.filter((entry) => {
      if (historyEqFilter !== 'all' && entry.eqId !== historyEqFilter) return false;
      if (historyResultFilter !== 'all' && entry.result !== historyResultFilter) return false;
      if (!q) return true;
      return [
        entry.inspectionId,
        entry.eqId,
        entry.eqName,
        entry.technicianName,
        entry.signatureName,
        entry.templateTitle ?? entry.templateId,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [signedInspections, historyQuery, historyEqFilter, historyResultFilter]);

  const displayedTemplates = React.useMemo(() => {
    const base = showArchivedTemplates ? allTemplates : templates;
    if (!freqFilter) return base;
    const freqLabel = FREQUENCY_LABELS[freqFilter];
    return base.filter((tpl) => {
      const hay = `${tpl.title} ${tpl.templateId} ${tpl.equipmentFamily}`;
      return hay.includes(freqLabel);
    });
  }, [showArchivedTemplates, allTemplates, templates, freqFilter]);

  const familySuggestions = React.useMemo(
    () => families.map((f) => f.name),
    [families],
  );

  const handleToggleTemplateArchive = async (tpl: InspectionTemplate) => {
    if (!currentUser) return;
    const res = await getMechanixDataService().setInspectionTemplateArchived(
      currentUser,
      tpl.templateId,
      !tpl.isArchived,
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    invalidateDemoData();
    toast.success(
      res.data.isArchived
        ? `התבנית ״${res.data.title}״ הועברה לארכיון (דוחות היסטוריים נשמרו).`
        : `התבנית ״${res.data.title}״ שוחזרה לפעילות.`,
    );
  };

  return (
    <PageContainer maxWidth="inspection">
      <PageHeader
        title={
          freqFilter === 'monthly'
            ? 'ביקורות חודשיות'
            : freqFilter === 'quarterly'
              ? 'ביקורות רבעוניות'
              : freqFilter === 'annual'
                ? 'ביקורות שנתיות'
                : 'ביקורות'
        }
        description={
          freqFilter
            ? `תצוגה ממוקדת לביקורות בתדירות ${FREQUENCY_LABELS[freqFilter]}.`
            : 'ביצוע ביקורות, היסטוריית דוחות חתומים להדפסת A4 וניהול תבניות עם ניהול מהדורות.'
        }
        meta={
          draftSavedAt ? (
            <Badge variant="info">
              <span>{SIGNATURE_STATUS_LABELS.draft}</span>
            </Badge>
          ) : null
        }
        actions={
          isAdmin ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingTemplate(null);
                setTemplateDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>תבנית ביקורת חדשה</span>
            </Button>
          ) : null
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as 'execute' | 'history' | 'templates')}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="execute">ביצוע ביקורת</TabsTrigger>
          <TabsTrigger value="history">היסטוריית ביקורות ({signedInspections.length})</TabsTrigger>
          <TabsTrigger value="templates">תבניות ביקורת ({templates.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="execute" className="space-y-4">
          {/* Template model switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {templates.map((tpl) => {
              const active = tpl.templateId === activeTemplate?.templateId;
              const label =
                tpl.templateId === 'demo-tpl-single'
                  ? 'דגם ציוד יחיד (הדגמה)'
                  : tpl.templateId === 'demo-tpl-fleet'
                    ? 'דגם סבב קבוצה (הדגמה)'
                    : tpl.title;
              return (
                <Button
                  key={tpl.templateId}
                  type="button"
                  variant={active ? 'default' : 'secondary'}
                  size="sm"
                  onClick={() => handleSelectTemplate(tpl.templateId)}
                >
                  <span>{label}</span>
                  {tpl.version && tpl.version > 1 ? (
                    <Badge variant="neutral">מהדורה {tpl.version}</Badge>
                  ) : null}
                </Button>
              );
            })}
          </div>

      {/* Saved demonstration drafts */}
      {savedDrafts.length > 0 ? (
        <Card>
          <CardHeader className="border-b border-border pb-2.5">
            <CardTitle className="text-[length:var(--fs-table)]">
              טיוטות הדגמה שמורות ({savedDrafts.length})
            </CardTitle>
          </CardHeader>
          {restoreError ? (
            <div className="border-b border-border px-4 py-3">
              <Alert variant="error" title="שחזור הטיוטה נחסם">
                {restoreError.message}
              </Alert>
            </div>
          ) : null}
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {savedDrafts.map((draft) => {
              const matchedEq = equipmentList.find((e) => e.eqId === draft.eqId);
              const matchedTpl = templates.find((t) => t.templateId === draft.templateId);
              const missingEq =
                equipmentLoaded && draft.eqId.trim().length > 0 && !matchedEq;
              const missingTpl = templatesLoaded && !matchedTpl;
              const eqLabel = matchedEq?.name || draft.eqId || 'ללא ציוד משויך';
              const tplLabel = matchedTpl?.title ?? draft.templateId;
              return (
                <div
                  key={draft.draftKey}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-table)] font-medium text-foreground">
                      <span className="truncate">
                        {eqLabel}
                        {draft.eqId ? (
                          <>
                            {' '}
                            (<TechCode>{draft.eqId}</TechCode>)
                          </>
                        ) : null}
                      </span>
                      {missingEq ? <Badge variant="error">ציוד לא קיים בקטלוג</Badge> : null}
                      {missingTpl ? <Badge variant="error">תבנית לא קיימת</Badge> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[length:var(--fs-badge)] text-muted-foreground">
                      <span className="truncate">{tplLabel}</span>
                      <span aria-hidden="true">·</span>
                      <TechCode>{formatDisplayDate(draft.inspectionDate)}</TechCode>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => handleRestoreDraft(draft)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>שחזור טיוטה</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => handleDeleteDraft(draft)}
                      aria-label={`מחיקת טיוטה עבור ${eqLabel}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>מחיקה</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {signatureInvalidated ? (
        <Alert variant="warning" title="החתימה הקודמת בוטלה עקב שינוי בטופס">
          בוצעה עריכה בפרטי הביקורת לאחר החתימה. כדי לסמן את התצוגה כ״חתום ומתויק״ יש לאשר חתימה
          מפורשת מחדש.
        </Alert>
      ) : null}

      {/* Completion Preview Card (when signed in demo) */}
      {completedRecord ? (
        <Card className="border-primary/40">
          <CardHeader className="border-b border-border pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                <CardTitle>תצוגה מקדימה של עותק חתום (הדגמה בלבד)</CardTitle>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant={completedRecord.result === 'passed_with_issues' ? 'warning' : 'success'}
                >
                  {INSPECTION_RESULT_LABELS[completedRecord.result]}
                </Badge>
                <Badge variant="info">
                  {SIGNATURE_STATUS_LABELS[completedRecord.signatureStatus]}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            <div className="grid grid-cols-1 gap-3 text-[length:var(--fs-table)] sm:grid-cols-3">
              <div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">ציוד</div>
                <div className="font-medium">
                  {completedRecord.eqName} (<TechCode>{completedRecord.eqId}</TechCode>)
                </div>
              </div>
              <div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">תאריך ביקורת</div>
                <TechCode className="font-medium">
                  {formatDisplayDate(completedRecord.inspectionDate)}
                </TechCode>
              </div>
              <div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">חתימת מבצע</div>
                <div className="font-medium">{completedRecord.signatureName}</div>
              </div>
            </div>

            {completedRecord.opensCorrectiveAction ? (
              <Alert variant="warning" title="נפתחת משימת טיפול מתקן נפרדת (Corrective Action)">
                הביקורת תועדה כ״בוצעה עם ליקויים״ ({completedRecord.failedItemsCount} סעיפים) לצד
                סטטוס החתימה ״חתום ומתויק״. התראת הליקוי נשארת פעילה עד לאישור סגירה מורשה.
              </Alert>
            ) : null}

            <Alert variant="info" title="סטטוס כשירות הציוד לא שונה אוטומטית">
              חתימה על ביקורת לעולם אינה מחזירה ציוד אוטומטית לכשירות (active). החזרה לשירות היא
              פעולה נפרדת ומפורשת בצירוף נימוק.
            </Alert>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedReportEntry(completedRecord.signedEntry)}
              >
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                <span>הצגת דוח A4 להדפסה</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <FormLayout onSubmit={handleCompleteSubmit}>
        {/* Section 1: Equipment Identification & Metadata */}
        <FormSection
          title="זיהוי ציוד ופרטי ביקורת"
          description="בחרו ציוד מהרשימה. תאריך הביקורת מחושב לפי שעון Asia/Jerusalem."
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              label="בחירת ציוד"
              htmlFor="inspection-eq-select"
              required
              error={form.formState.errors.eqId?.message}
              className="md:col-span-2"
            >
              <Controller
                control={form.control}
                name="eqId"
                render={({field}) => (
                  <Combobox
                    id="inspection-eq-select"
                    options={equipmentOptions}
                    value={field.value}
                    onValueChange={handleEquipmentChange}
                    placeholder="בחרו ציוד לביקורת..."
                    searchPlaceholder="חיפוש לפי שם או קוד ציוד..."
                    invalid={Boolean(form.formState.errors.eqId)}
                  />
                )}
              />
            </FormField>

            {selectedEquipment ? (
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-dropdown)] border border-border bg-secondary/40 px-4 py-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <TechCode className="font-semibold text-[var(--interactive-fg)]">
                      {selectedEquipment.eqId}
                    </TechCode>
                    <span className="font-medium text-foreground">{selectedEquipment.name}</span>
                  </div>
                  <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                    {selectedEquipment.location.building} · {selectedEquipment.location.department}
                    {selectedEquipment.serialNumber ? (
                      <>
                        {' '}
                        · סידורי: <TechCode>{selectedEquipment.serialNumber}</TechCode>
                      </>
                    ) : null}
                  </div>
                </div>
                <EquipmentStatusBadge status={selectedEquipment.status} />
              </div>
            ) : null}

            {equipmentSchedules.length > 0 ? (
              <div className="md:col-span-2 space-y-2 rounded-[var(--radius-dropdown)] border border-border bg-card px-4 py-3 text-[length:var(--fs-badge)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="inspection-schedule-select"
                    className="font-medium text-foreground"
                  >
                    שיוך לתזמון תחזוקה פעיל ({equipmentSchedules.length})
                  </label>
                  {linkedSchedule ? (
                    <Badge variant="outline">
                      {linkedSchedule.isExternalVendor ? 'גורם חוץ' : 'צוות פנימי'}
                    </Badge>
                  ) : null}
                </div>
                <select
                  id="inspection-schedule-select"
                  value={linkedSchedule?.schedId ?? 'none'}
                  onChange={(e) => setSelectedSchedOverride(e.target.value)}
                  className="mech-field h-[var(--control-h-sm)] w-full px-2.5 text-[length:var(--fs-table)]"
                >
                  {equipmentSchedules.map((sched) => (
                    <option key={sched.schedId} value={sched.schedId}>
                      {sched.title} ({sched.schedId}) · {FREQUENCY_LABELS[sched.frequency]} · יעד{' '}
                      {formatDisplayDate(sched.nextDueIso)}
                    </option>
                  ))}
                  <option value="none">ביקורת יזומה ללא שיוך לתזמון</option>
                </select>
                {linkedSchedule ? (
                  <div className="text-muted-foreground">
                    תזמון מקושר: {linkedSchedule.title} (<TechCode>{linkedSchedule.schedId}</TechCode>)
                    {' · '}
                    {SCHEDULING_POLICY_LABELS[linkedSchedule.policy]}
                  </div>
                ) : null}
              </div>
            ) : null}

            <FormField
              label="תאריך ביקורת"
              htmlFor="inspection-date"
              required
              error={form.formState.errors.inspectionDate?.message}
            >
              <Input
                id="inspection-date"
                type="date"
                className="mech-code"
                aria-invalid={Boolean(form.formState.errors.inspectionDate)}
                {...form.register('inspectionDate')}
              />
            </FormField>

            <FormField
              label="מבצע הביקורת"
              htmlFor="inspection-technician"
              required
              error={form.formState.errors.technicianName?.message}
            >
              <Input
                id="inspection-technician"
                aria-invalid={Boolean(form.formState.errors.technicianName)}
                {...form.register('technicianName')}
              />
            </FormField>
          </div>
        </FormSection>

        {/* Section 2: Demonstration Checklist */}
        {activeTemplate ? (
          <FormSection
            title={activeTemplate.title}
            description="סמנו עבור כל סעיף: תקין, ליקוי או לא רלוונטי. סעיפי חובה נגזרים מהתבנית בלבד."
          >
            <div className="divide-y divide-border rounded-[var(--radius-dropdown)] border border-border bg-card">
              {activeTemplate.items.map((item, idx) => {
                const currentAnswer = watchedItems?.[idx];
                const selectedVal = currentAnswer?.value ?? '';
                const needsNaNote =
                  selectedVal === 'na' &&
                  activeTemplate.requireNaJustification &&
                  (currentAnswer?.note ?? '').trim().length === 0;

                const prevSection = idx > 0 ? activeTemplate.items[idx - 1]?.section : undefined;
                const showSectionHeader =
                  Boolean(item.section?.trim()) && item.section?.trim() !== prevSection?.trim();

                return (
                  <div key={item.index} className="space-y-3 p-4">
                    {showSectionHeader ? (
                      <div className="rounded-[var(--radius-btn-sm)] bg-secondary/45 px-2.5 py-1 text-[length:var(--fs-badge)] font-semibold text-foreground">
                        {item.section}
                      </div>
                    ) : null}
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mech-code text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                            {String(item.index + 1).padStart(2, '0')}
                          </span>
                          <span className="text-[length:var(--fs-table)] font-medium text-foreground">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.isMandatory ? <Badge variant="neutral">חובה בתבנית</Badge> : null}
                          {item.isCritical ? <Badge variant="warning">סעיף קריטי</Badge> : null}
                        </div>
                      </div>

                      <RadioGroupPrimitive.Root
                        value={selectedVal}
                        onValueChange={(nextValue) => {
                          form.setValue(`items.${idx}.index`, item.index, {
                            shouldDirty: false,
                          });
                          form.setValue(`items.${idx}.value`, nextValue as InspectionItemValue, {
                            shouldDirty: true,
                          });
                          markFormEdited();
                        }}
                        aria-label={`תוצאת ${item.label}`}
                        className="inline-flex shrink-0 flex-wrap items-center gap-1.5"
                      >
                        {ITEM_CHOICES.map((choice) => {
                          const isSelected = selectedVal === choice.value;
                          return (
                            <RadioGroupPrimitive.Item
                              key={choice.value}
                              value={choice.value}
                              className={cn(
                                'min-h-[var(--control-h-sm)] rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-secondary)] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ring',
                                isSelected
                                  ? choice.activeClass
                                  : 'border-border bg-secondary/45 text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {choice.label}
                            </RadioGroupPrimitive.Item>
                          );
                        })}
                      </RadioGroupPrimitive.Root>
                    </div>

                    <div>
                      <Input
                        placeholder={
                          selectedVal === 'na'
                            ? 'נימוק חובה לסימון לא רלוונטי (NA)...'
                            : selectedVal === 'fail'
                              ? 'תיאור הליקוי שנמצא...'
                              : 'הערה לסעיף (אופציונלי)...'
                        }
                        aria-label={`הערה לסעיף ${item.index + 1}`}
                        aria-invalid={needsNaNote || undefined}
                        {...form.register(`items.${idx}.note`)}
                      />
                      {needsNaNote ? (
                        <p className="mt-1 text-[length:var(--fs-badge)] font-medium text-[var(--status-error-fg)]">
                          נדרש נימוק בעת סימון ״לא רלוונטי״ לפי הגדרת התבנית.
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </FormSection>
        ) : null}

        {/* Section 3: Notes, Validation & Signature Preview */}
        <FormSection title="הערות כלליות וחתימת תצוגה מקדימה">
          <FormField
            label="הערות כלליות"
            htmlFor="inspection-notes"
            error={form.formState.errors.generalNotes?.message}
          >
            <Textarea
              id="inspection-notes"
              placeholder="הערות משלימות להדגמת הטופס..."
              {...form.register('generalNotes')}
            />
          </FormField>

          <Separator />

          {/* Live Domain Rule Evaluation Banner */}
          {evaluation ? (
            evaluation.canComplete ? (
              evaluation.result === 'passed_with_issues' ? (
                <Alert variant="warning" title={`תוצאה צפויה: ${INSPECTION_RESULT_LABELS.passed_with_issues}`}>
                  נמצאו {evaluation.failedIndices.length} ליקויים. התוצאה לא תוצג כ״בוצעה ללא
                  ליקויים״ ותיפתח משימת טיפול מתקן נפרדת.
                </Alert>
              ) : (
                <Alert variant="success" title={`תוצאה צפויה: ${INSPECTION_RESULT_LABELS.passed}`}>
                  כל סעיפי החובה מולאו וניתן להציג חתימת הדגמה.
                </Alert>
              )
            ) : (
              <Alert variant="error" title="לא ניתן להשלים את הביקורת">
                <ul className="mt-1 list-disc space-y-0.5 ps-4">
                  {evaluation.blockingReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </Alert>
            )
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              label="שם מלא לחתימת הדגמה"
              htmlFor="inspection-signature"
              required
              hint="זהות המבצע אינה מהווה חתימה. יש להזין שם ולאשר חתימה מפורשת לתצוגה מקדימה בלבד."
              error={form.formState.errors.signatureName?.message}
            >
              <Input
                id="inspection-signature"
                placeholder="הזינו שם מלא לאישור חתימה..."
                aria-invalid={Boolean(form.formState.errors.signatureName)}
                {...form.register('signatureName')}
              />
            </FormField>

            <div className="flex flex-col justify-center rounded-[var(--radius-dropdown)] border border-dashed border-border bg-secondary/35 p-3.5 text-[length:var(--fs-secondary)]">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <ShieldAlert className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                <span>תצוגת חתימה</span>
              </div>
              <div className="mt-1 text-muted-foreground" data-testid="signature-preview-status">
                {completedRecord
                  ? `חתום (הדגמה): ${completedRecord.signatureName} · ${SIGNATURE_STATUS_LABELS.signed_and_filed}`
                  : watchedSignature.trim()
                    ? `טרם נחתם — ממתין ללחיצה על ״חתימה והשלמת תצוגה״ (${watchedSignature.trim()})`
                    : 'טרם נחתם — הזינו שם חותם ולחצו על ״חתימה והשלמת תצוגה״'}
              </div>
            </div>
          </div>
        </FormSection>

        <ActionBar
          sticky
          leading={
            <span className="inline-flex items-center gap-1.5">
              {evaluation?.canComplete ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" strokeWidth={1.75} />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[var(--status-warning)]" strokeWidth={1.75} />
              )}
              <span>
                {evaluation?.canComplete
                  ? 'מוכן להשלמת תצוגה מקדימה'
                  : 'יש להשלים את סעיפי החובה לפני חתימה'}
              </span>
            </span>
          }
          trailing={
            <>
              <Button type="button" variant="secondary" onClick={handleSaveDraft}>
                <Save className="h-[18px] w-[18px]" strokeWidth={1.75} />
                <span>שמירת טיוטה</span>
              </Button>
              <Button type="submit" disabled={!evaluation?.canComplete}>
                <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
                <span>חתימה והשלמת תצוגה</span>
              </Button>
            </>
          }
        />
      </FormLayout>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <PageToolbar
            start={
              <>
                <Input
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="חיפוש לפי קוד ביקורת, ציוד, תבנית או מבצע..."
                  aria-label="חיפוש בהיסטוריית ביקורות"
                  className="min-w-[200px] flex-1 sm:max-w-xs"
                />
                <select
                  aria-label="סינון לפי ציוד"
                  value={historyEqFilter}
                  onChange={(e) => setHistoryEqFilter(e.target.value)}
                  className="mech-field h-[var(--control-h-md)] px-2.5 text-[length:var(--fs-table)]"
                >
                  <option value="all">כל הציוד</option>
                  {equipmentList.map((eq) => (
                    <option key={eq.eqId} value={eq.eqId}>
                      {eq.eqId} · {eq.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="סינון לפי תוצאת ביקורת"
                  value={historyResultFilter}
                  onChange={(e) =>
                    setHistoryResultFilter(
                      e.target.value as 'all' | 'passed' | 'passed_with_issues',
                    )
                  }
                  className="mech-field h-[var(--control-h-md)] px-2.5 text-[length:var(--fs-table)]"
                >
                  <option value="all">כל התוצאות</option>
                  <option value="passed">{INSPECTION_RESULT_LABELS.passed}</option>
                  <option value="passed_with_issues">
                    {INSPECTION_RESULT_LABELS.passed_with_issues}
                  </option>
                </select>
              </>
            }
          />

          {filteredHistory.length === 0 ? (
            <EmptyState
              title="אין דוחות ביקורת חתומים להצגה"
              description="ביקורות שנחתמו בלשונית ביצוע ביקורת יישמרו כאן כצילום מצב בלתי ניתן לשינוי להדפסת A4."
            />
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((entry) => (
                <Card key={entry.inspectionId}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TechCode className="font-semibold text-[var(--interactive-fg)]">
                          {entry.inspectionId}
                        </TechCode>
                        <Badge
                          variant={entry.result === 'passed_with_issues' ? 'warning' : 'success'}
                        >
                          {INSPECTION_RESULT_LABELS[entry.result]}
                        </Badge>
                        <Badge variant="info">{SIGNATURE_STATUS_LABELS[entry.signatureStatus]}</Badge>
                        {entry.templateVersion ? (
                          <Badge variant="outline">מהדורה {entry.templateVersion}</Badge>
                        ) : null}
                      </div>
                      <div className="text-[length:var(--fs-table)] font-semibold text-foreground">
                        <Link
                          to="/equipment/$id"
                          params={{id: entry.eqId}}
                          className="hover:underline"
                        >
                          {entry.eqName} (<TechCode>{entry.eqId}</TechCode>)
                        </Link>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[length:var(--fs-badge)] text-muted-foreground">
                        <span>{entry.templateTitle ?? entry.templateId}</span>
                        <span aria-hidden="true">·</span>
                        <TechCode>{formatDisplayDate(entry.inspectionDate)}</TechCode>
                        <span aria-hidden="true">·</span>
                        <span>מבצע: {entry.technicianName}</span>
                        <span aria-hidden="true">·</span>
                        <span>חתימה: {entry.signatureName}</span>
                        {entry.schedId ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              תזמון: <TechCode>{entry.schedId}</TechCode>
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {entry.correctiveActionId ? (
                        <Button asChild variant="secondary" size="xs">
                          <Link to="/tasks">פעולה מתקנת ({entry.correctiveActionId})</Link>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => setSelectedReportEntry(entry)}
                      >
                        <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>דוח A4</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[length:var(--fs-secondary)] text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--primary)]"
                checked={showArchivedTemplates}
                onChange={(e) => setShowArchivedTemplates(e.target.checked)}
              />
              <span>הצגת תבניות בארכיון ({allTemplates.filter((t) => t.isArchived).length})</span>
            </label>
            {!isAdmin ? (
              <Badge variant="neutral">ניהול תבניות מורשה למנהל מערכת בלבד</Badge>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {displayedTemplates.map((tpl) => (
              <Card key={tpl.templateId} className={tpl.isArchived ? 'opacity-75' : undefined}>
                <CardHeader className="border-b border-border pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <TechCode className="text-[length:var(--fs-badge)]">
                          {tpl.templateId}
                        </TechCode>
                        <Badge variant="outline">מהדורה {tpl.version ?? 1}</Badge>
                        {tpl.isArchived ? <Badge variant="archived">בארכיון</Badge> : null}
                      </div>
                      <CardTitle className="text-[length:var(--fs-table)]">{tpl.title}</CardTitle>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-3 text-[length:var(--fs-badge)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">
                      {tpl.model === 'single_equipment' ? 'ציוד יחיד' : 'סבב קבוצה'}
                    </Badge>
                    {tpl.equipmentFamily ? (
                      <Badge variant="info">משפחה: {tpl.equipmentFamily}</Badge>
                    ) : null}
                    <Badge variant="outline">{tpl.items.length} סעיפים</Badge>
                    <Badge variant="outline">{tpl.mandatoryItemIndices.length} חובה</Badge>
                    {tpl.criticalItemIndices.length > 0 ? (
                      <Badge variant="warning">{tpl.criticalItemIndices.length} קריטיים</Badge>
                    ) : null}
                  </div>
                  <div className="text-muted-foreground">
                    {tpl.requireNaJustification
                      ? 'נדרש נימוק בעת סימון לא רלוונטי (NA).'
                      : 'נימוק ל־NA אופציונלי בתבנית זו.'}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                    {!tpl.isArchived ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          handleSelectTemplate(tpl.templateId);
                          setActiveTab('execute');
                        }}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>שימוש לביקורת</span>
                      </Button>
                    ) : null}
                    {isAdmin ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setEditingTemplate(tpl);
                            setTemplateDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>עריכה</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => handleToggleTemplateArchive(tpl)}
                        >
                          <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>{tpl.isArchived ? 'שחזור' : 'ארכיון'}</span>
                        </Button>
                      </>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <DialogLayout
        open={pendingTransition !== null}
        onOpenChange={(open) => {
          if (!open) handleCancelTransition();
        }}
        title="שינויים שלא נשמרו בטופס הביקורת"
        description={
          pendingTransition?.type === 'restore'
            ? 'שחזור הטיוטה יחליף את הנתונים הנוכחיים בטופס. בחרו כיצד להמשיך.'
            : 'מעבר לציוד או לתבנית אחרת יאפס את הנתונים הנוכחיים כדי למנוע העברה בין רשומות.'
        }
        footer={
          <>
            <Button type="button" variant="secondary" onClick={handleCancelTransition}>
              ביטול והישארות ברשומה הנוכחית
            </Button>
            <Button type="button" variant="destructive" onClick={handleConfirmDiscardAndContinue}>
              התעלמות משינויים והמשך
            </Button>
            <Button type="button" onClick={handleConfirmSaveAndContinue}>
              <Save className="h-4 w-4" strokeWidth={1.75} />
              <span>שמירת טיוטה והמשך</span>
            </Button>
          </>
        }
      >
        <p className="text-[length:var(--fs-secondary)] text-muted-foreground">
          תשובות סעיפים, הערות לסעיפים, הערות כלליות וחתימות לעולם אינם מועברים אוטומטית בין
          רשומות ציוד או תבניות ביקורת.
        </p>
      </DialogLayout>

      {currentUser ? (
        <InspectionTemplateDialog
          open={templateDialogOpen}
          onOpenChange={setTemplateDialogOpen}
          actor={currentUser}
          editingTemplate={editingTemplate}
          familySuggestions={familySuggestions}
          onSaved={(tpl) => {
            invalidateDemoData();
            if (!editingTemplate) {
              setSelectedTemplateId(tpl.templateId);
            }
          }}
        />
      ) : null}

      <InspectionReportDialog
        entry={activeReportEntry}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedReportEntry(null);
            if (search.inspectionId) {
              setDismissedUrlInspectionId(search.inspectionId);
            }
          }
        }}
      />
    </PageContainer>
  );
}
