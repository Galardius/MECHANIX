import * as React from 'react';
import {Link, useSearch} from '@tanstack/react-router';
import {
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileBadge2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import {toast} from 'sonner';
import {
  CERTIFICATE_STATUS_LABELS,
  CONTACT_KIND_LABELS,
  ROLE_LABELS,
} from '@shared/constants/labels';
import {addCalendarDaysIso, diffDaysIso, formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import {hasPermission} from '@shared/domain/permissions';
import {
  MAX_CERTIFICATE_ALERT_DAYS,
  MIN_CERTIFICATE_ALERT_DAYS,
  canVerifyVendorCertificate,
  clampCertificateAlertDays,
  evaluateVendorCertificate,
} from '@shared/domain/vendorCertificates';
import type {
  CertificateComputedStatus,
  ContactKind,
  ContactPreview,
  VendorCertificateRecord,
} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useContactsPreview,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useVendorCertificates,
} from '@/hooks/useMechanixData';
import {parsePhoneNumbers, toTelHref, toWhatsAppHref} from '@/lib/phoneLinks';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {TechCode} from '@/components/common/StatusIndicators';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';

const EMPTY_CERTIFICATES: readonly VendorCertificateRecord[] = [];

const CERT_BADGE_VARIANT: Record<
  CertificateComputedStatus,
  'success' | 'warning' | 'error' | 'info'
> = {
  verified: 'success',
  pending_verification: 'info',
  expiring_soon: 'warning',
  expired: 'error',
};

export function ContactsPage() {
  const search = useSearch({strict: false}) as {tab?: string; contactId?: string};
  const {activeUserId, preferences, updatePreferences} = useTheme();
  const favoriteSet = React.useMemo(
    () => new Set(preferences.favoriteContactIds),
    [preferences.favoriteContactIds],
  );
  const [favoritesOnly, setFavoritesOnly] = React.useState(false);

  const toggleFavoriteContact = React.useCallback(
    (contactId: string) => {
      const current = preferences.favoriteContactIds;
      const next = current.includes(contactId)
        ? current.filter((id) => id !== contactId)
        : [contactId, ...current];
      updatePreferences({favoriteContactIds: next});
    },
    [preferences.favoriteContactIds, updatePreferences],
  );
  const {currentUser} = useCatalogActor(activeUserId);
  const {data: equipmentList = []} = useEquipmentList();
  const [showArchived, setShowArchived] = React.useState(false);

  const {
    data: contacts = [],
    isLoading: contactsLoading,
    isError: contactsError,
    refetch: refetchContacts,
  } = useContactsPreview({includeArchived: showArchived});
  const {
    data: certData,
    isLoading: certsLoading,
    isError: certsError,
    refetch: refetchCerts,
  } = useVendorCertificates({includeArchived: showArchived});
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const isAdmin = currentUser ? hasPermission(currentUser.role, 'manage_users_and_base_data') : false;
  const canAddCert = currentUser
    ? hasPermission(currentUser.role, 'report_corrective_action')
    : false;
  const canVerify = currentUser ? canVerifyVendorCertificate(currentUser.role) : false;

  const initialTab = React.useMemo<'departments' | 'vendors' | 'certificates'>(() => {
    if (search.tab === 'vendors' || search.tab === 'certificates' || search.tab === 'departments') {
      return search.tab;
    }
    if (search.contactId) {
      const target = contacts.find((c) => c.contactId === search.contactId);
      if (target && target.kind !== 'department') return 'vendors';
    }
    return 'departments';
  }, [search.tab, search.contactId, contacts]);

  const [tabOverride, setTabOverride] = React.useState<
    'departments' | 'vendors' | 'certificates' | null
  >(null);
  const activeTab = tabOverride ?? initialTab;

  const [query, setQuery] = React.useState('');
  const [vendorKindFilter, setVendorKindFilter] = React.useState<'all' | 'vendor' | 'service_provider'>(
    'all',
  );

  // Contact Create / Edit dialog state
  const [contactDialogOpen, setContactDialogOpen] = React.useState(false);
  const [editingContact, setEditingContact] = React.useState<ContactPreview | null>(null);
  const [contactName, setContactName] = React.useState('');
  const [contactRoleTitle, setContactRoleTitle] = React.useState('');
  const [contactOrg, setContactOrg] = React.useState('');
  const [contactKind, setContactKind] = React.useState<ContactKind>('vendor');
  const [contactPhone, setContactPhone] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [contactLinkedEqIds, setContactLinkedEqIds] = React.useState<string[]>([]);
  const [contactAgreementStart, setContactAgreementStart] = React.useState('');
  const [contactAgreementEnd, setContactAgreementEnd] = React.useState('');
  const [contactNotes, setContactNotes] = React.useState('');

  // Certificate Create / Edit dialog state
  const [certDialogOpen, setCertDialogOpen] = React.useState(false);
  const [editingCert, setEditingCert] = React.useState<VendorCertificateRecord | null>(null);
  const [certContactId, setCertContactId] = React.useState('');
  const [vendorName, setVendorName] = React.useState('');
  const [certLinkedEqIds, setCertLinkedEqIds] = React.useState<string[]>([]);
  const [certType, setCertType] = React.useState('');
  const [certNumber, setCertNumber] = React.useState('');
  const [issuedIso, setIssuedIso] = React.useState(() => getTodayIso());
  const [expiresIso, setExpiresIso] = React.useState(() => addCalendarDaysIso(getTodayIso(), 365));
  const [certNotes, setCertNotes] = React.useState('');

  const alertWindowDays = certData?.alertWindowDays ?? 45;
  const certificates = certData?.items ?? EMPTY_CERTIFICATES;
  const todayIso = getTodayIso();

  const [alertDaysDraft, setAlertDaysDraft] = React.useState<string | null>(null);
  const effectiveAlertDaysDraft = alertDaysDraft ?? String(alertWindowDays);

  const normalizedQuery = query.trim().toLowerCase();

  const activeEquipment = React.useMemo(
    () => equipmentList.filter((eq) => eq.status !== 'archived'),
    [equipmentList],
  );

  const matchesContactQuery = React.useCallback(
    (c: ContactPreview) => {
      if (search.contactId && !normalizedQuery && c.contactId === search.contactId) {
        return true;
      }
      if (!normalizedQuery) return true;
      return [
        c.name,
        c.roleTitle,
        c.departmentOrVendor,
        c.phone,
        c.email ?? '',
        c.notes ?? '',
        ...(c.linkedEquipmentIds ?? []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    },
    [normalizedQuery, search.contactId],
  );

  const departmentContacts = React.useMemo(() => {
    const list = contacts.filter(
      (c) =>
        c.kind === 'department' &&
        (!favoritesOnly || favoriteSet.has(c.contactId)) &&
        matchesContactQuery(c),
    );
    return [...list].sort(
      (a, b) => Number(favoriteSet.has(b.contactId)) - Number(favoriteSet.has(a.contactId)),
    );
  }, [contacts, matchesContactQuery, favoritesOnly, favoriteSet]);

  const vendorAndProviderContacts = React.useMemo(() => {
    const list = contacts.filter((c) => {
      if (c.kind === 'department') return false;
      if (vendorKindFilter !== 'all' && c.kind !== vendorKindFilter) return false;
      if (favoritesOnly && !favoriteSet.has(c.contactId)) return false;
      return matchesContactQuery(c);
    });
    return [...list].sort(
      (a, b) => Number(favoriteSet.has(b.contactId)) - Number(favoriteSet.has(a.contactId)),
    );
  }, [contacts, vendorKindFilter, matchesContactQuery, favoritesOnly, favoriteSet]);

  const filteredCertificates = React.useMemo(
    () =>
      certificates.filter((cert) => {
        if (!normalizedQuery) return true;
        return [
          cert.vendorName,
          cert.certificateType,
          cert.certificateNumber,
          cert.notes ?? '',
          ...(cert.linkedEquipmentIds ?? []),
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery);
      }),
    [certificates, normalizedQuery],
  );

  const attentionCertCount = React.useMemo(
    () =>
      certificates.filter(
        (c) => !c.isArchived && evaluateVendorCertificate(c, alertWindowDays).requiresAttention,
      ).length,
    [certificates, alertWindowDays],
  );

  const openCreateContact = (defaultKind: ContactKind) => {
    setEditingContact(null);
    setContactName('');
    setContactRoleTitle('');
    setContactOrg('');
    setContactKind(defaultKind);
    setContactPhone('');
    setContactEmail('');
    setContactLinkedEqIds([]);
    setContactAgreementStart('');
    setContactAgreementEnd('');
    setContactNotes('');
    setContactDialogOpen(true);
  };

  const openEditContact = (contact: ContactPreview) => {
    setEditingContact(contact);
    setContactName(contact.name);
    setContactRoleTitle(contact.roleTitle);
    setContactOrg(contact.departmentOrVendor);
    setContactKind(contact.kind);
    setContactPhone(contact.phone);
    setContactEmail(contact.email ?? '');
    setContactLinkedEqIds([...(contact.linkedEquipmentIds ?? [])]);
    setContactAgreementStart(contact.serviceAgreementStartIso ?? '');
    setContactAgreementEnd(contact.serviceAgreementEndIso ?? '');
    setContactNotes(contact.notes ?? '');
    setContactDialogOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const payload = {
      name: contactName,
      roleTitle: contactRoleTitle,
      departmentOrVendor: contactOrg,
      kind: contactKind,
      phone: contactPhone,
      email: contactEmail,
      linkedEquipmentIds: contactLinkedEqIds,
      serviceAgreementStartIso: contactAgreementStart,
      serviceAgreementEndIso: contactAgreementEnd,
      notes: contactNotes,
    };

    const res = editingContact
      ? await getMechanixDataService().updateContact(currentUser, editingContact.contactId, payload)
      : await getMechanixDataService().createContact(currentUser, payload);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    invalidateDemoData(['contacts', 'equipment', 'search']);
    setContactDialogOpen(false);
    toast.success(
      editingContact
        ? `פרטי ${res.data.name} עודכנו.`
        : `נוסף איש קשר חדש: ${res.data.name}.`,
    );
  };

  const handleToggleContactArchive = async (contact: ContactPreview) => {
    if (!currentUser) return;
    const res = await getMechanixDataService().setContactArchived(
      currentUser,
      contact.contactId,
      !contact.isArchived,
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    invalidateDemoData(['contacts', 'equipment', 'search']);
    toast.success(
      res.data.isArchived
        ? `איש הקשר ״${res.data.name}״ הועבר לארכיון.`
        : `איש הקשר ״${res.data.name}״ שוחזר.`,
    );
  };

  const openCreateCertificate = () => {
    setEditingCert(null);
    setCertContactId('');
    setVendorName('');
    setCertLinkedEqIds([]);
    setCertType('');
    setCertNumber('');
    setIssuedIso(getTodayIso());
    setExpiresIso(addCalendarDaysIso(getTodayIso(), 365));
    setCertNotes('');
    setTabOverride('certificates');
    setCertDialogOpen(true);
  };

  const openEditCertificate = (cert: VendorCertificateRecord) => {
    setEditingCert(cert);
    setCertContactId(cert.contactId ?? '');
    setVendorName(cert.vendorName);
    setCertLinkedEqIds([...(cert.linkedEquipmentIds ?? [])]);
    setCertType(cert.certificateType);
    setCertNumber(cert.certificateNumber);
    setIssuedIso(cert.issuedIso);
    setExpiresIso(cert.expiresIso);
    setCertNotes(cert.notes ?? '');
    setCertDialogOpen(true);
  };

  const handleSaveAlertDays = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(effectiveAlertDaysDraft);
    const saved = await getMechanixDataService().setCertificateAlertDays(numeric);
    setAlertDaysDraft(null);
    invalidateDemoData(['contacts', 'alerts', 'dashboard']);
    toast.success(`חלון התראת פקיעת אישורי ספקים עודכן ל־${saved} ימים.`);
  };

  const handleSaveCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const payload = {
      vendorName,
      contactId: certContactId || undefined,
      linkedEquipmentIds: certLinkedEqIds,
      certificateType: certType,
      certificateNumber: certNumber,
      issuedIso,
      expiresIso,
      notes: certNotes,
    };

    const result = editingCert
      ? await getMechanixDataService().updateVendorCertificate(currentUser, editingCert.certId, payload)
      : await getMechanixDataService().addVendorCertificate(currentUser, payload);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData(['contacts', 'alerts', 'dashboard', 'equipment']);
    setCertDialogOpen(false);
    toast.success(
      editingCert
        ? `אישור הספק ${result.data.certificateNumber} עודכן.`
        : 'נוסף אישור ספק חדש בסטטוס ״ממתין לאימות״ (אינו מסומן כמאומת אוטומטית).',
    );
  };

  const handleToggleCertArchive = async (cert: VendorCertificateRecord) => {
    if (!currentUser) return;
    const res = await getMechanixDataService().setVendorCertificateArchived(
      currentUser,
      cert.certId,
      !cert.isArchived,
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    invalidateDemoData(['contacts', 'alerts', 'dashboard', 'equipment']);
    toast.success(
      res.data.isArchived
        ? `אישור ${res.data.certificateNumber} הועבר לארכיון.`
        : `אישור ${res.data.certificateNumber} שוחזר.`,
    );
  };

  const handleVerifyCertificate = async (certId: string) => {
    if (!currentUser) return;
    const result = await getMechanixDataService().verifyVendorCertificate(currentUser, certId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData(['contacts', 'alerts', 'dashboard']);
    toast.success(`אישור ${result.data.certificateNumber} אומת בהצלחה.`);
  };

  const renderContactCard = (contact: ContactPreview) => {
    const isHighlighted = search.contactId === contact.contactId;
    const agreementDaysLeft = contact.serviceAgreementEndIso
      ? diffDaysIso(todayIso, contact.serviceAgreementEndIso)
      : null;

    return (
      <Card
        key={contact.contactId}
        className={
          contact.isArchived
            ? 'opacity-75'
            : isHighlighted
              ? 'border-primary/60'
              : undefined
        }
      >
        <CardContent className="space-y-2.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-1.5">
              <button
                type="button"
                onClick={() => toggleFavoriteContact(contact.contactId)}
                aria-pressed={favoriteSet.has(contact.contactId)}
                aria-label={
                  favoriteSet.has(contact.contactId)
                    ? `הסרת ${contact.name} ממועדפים`
                    : `הוספת ${contact.name} למועדפים`
                }
                className="mt-0.5 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-secondary"
              >
                <Star
                  className={
                    favoriteSet.has(contact.contactId)
                      ? 'h-4 w-4 fill-[var(--freq-quarterly)] text-[var(--freq-quarterly)]'
                      : 'h-4 w-4 text-muted-foreground'
                  }
                  strokeWidth={1.75}
                />
              </button>
              <div className="min-w-0">
                <div className="font-semibold text-foreground">{contact.name}</div>
                <div className="text-[length:var(--fs-secondary)] text-muted-foreground">
                  {contact.roleTitle}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1">
              <Badge variant={contact.kind === 'department' ? 'neutral' : 'outline'}>
                {CONTACT_KIND_LABELS[contact.kind]}
              </Badge>
              {contact.isArchived ? <Badge variant="archived">בארכיון</Badge> : null}
            </div>
          </div>

          <div className="text-[length:var(--fs-badge)] font-medium text-muted-foreground">
            {contact.departmentOrVendor}
          </div>

          {contact.serviceAgreementStartIso || contact.serviceAgreementEndIso ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>
                הסכם שירות:{' '}
                {contact.serviceAgreementStartIso
                  ? formatDisplayDate(contact.serviceAgreementStartIso)
                  : '—'}{' '}
                –{' '}
                {contact.serviceAgreementEndIso
                  ? formatDisplayDate(contact.serviceAgreementEndIso)
                  : '—'}
              </span>
              {agreementDaysLeft !== null && agreementDaysLeft < 0 ? (
                <Badge variant="error">הסכם פג תוקף</Badge>
              ) : agreementDaysLeft !== null && agreementDaysLeft <= alertWindowDays ? (
                <Badge variant="warning">מתקרב לחידוש ({agreementDaysLeft} ימים)</Badge>
              ) : null}
            </div>
          ) : null}

          {contact.linkedEquipmentIds && contact.linkedEquipmentIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {contact.linkedEquipmentIds.map((eqId) => (
                <Link
                  key={eqId}
                  to="/equipment/$id"
                  params={{id: eqId}}
                  className="inline-flex items-center rounded-[var(--radius-badge)] border border-border bg-secondary/45 px-2 py-0.5 text-[length:var(--fs-badge)] font-medium text-[var(--interactive-fg)] hover:underline"
                >
                  <TechCode>{eqId}</TechCode>
                </Link>
              ))}
            </div>
          ) : null}

          {contact.notes ? (
            <p className="text-[length:var(--fs-badge)] text-muted-foreground">{contact.notes}</p>
          ) : null}

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-[length:var(--fs-table)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {(() => {
                const phones = parsePhoneNumbers(contact.phone);
                if (phones.length === 0) {
                  return (
                    <span className="inline-flex items-center gap-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
                      <Phone className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span>לא צוין טלפון</span>
                    </span>
                  );
                }
                return (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {phones.map((num) => (
                      <a
                        key={num}
                        href={toTelHref(num)}
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--interactive-fg)] hover:underline"
                        aria-label={`חיוג אל ${contact.name} במספר ${num}`}
                      >
                        <Phone className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                        <TechCode>{num}</TechCode>
                      </a>
                    ))}
                  </div>
                );
              })()}
              {isAdmin ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => openEditContact(contact)}
                    aria-label={`עריכת ${contact.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => handleToggleContactArchive(contact)}
                    aria-label={
                      contact.isArchived ? `שחזור ${contact.name}` : `העברת ${contact.name} לארכיון`
                    }
                  >
                    {contact.isArchived ? (
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                  </Button>
                </div>
              ) : null}
            </div>

            {contact.email ? (
              <a
                href={`mailto:${contact.email}`}
                className="inline-flex items-center gap-1.5 text-[length:var(--fs-badge)] text-muted-foreground hover:text-[var(--interactive-fg)] hover:underline"
              >
                <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <TechCode>{contact.email}</TechCode>
              </a>
            ) : null}

            {/* Quick action buttons rendered strictly when real contact info exists */}
            {(() => {
              const phones = parsePhoneNumbers(contact.phone);
              const firstPhone = phones[0] ?? null;
              const waHref = firstPhone ? toWhatsAppHref(firstPhone) : null;
              const hasEmail = Boolean(contact.email?.trim());
              if (!firstPhone && !waHref && !hasEmail) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {firstPhone ? (
                    <Button asChild variant="secondary" size="xs">
                      <a href={toTelHref(firstPhone)}>
                        <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>חיוג</span>
                      </a>
                    </Button>
                  ) : null}
                  {waHref ? (
                    <Button asChild variant="secondary" size="xs">
                      <a href={waHref} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>וואטסאפ</span>
                      </a>
                    </Button>
                  ) : null}
                  {hasEmail ? (
                    <Button asChild variant="secondary" size="xs">
                      <a href={`mailto:${contact.email!.trim()}`}>
                        <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>מייל</span>
                      </a>
                    </Button>
                  ) : null}
                </div>
              );
            })()}
          </div>
        </CardContent>
      </Card>
    );
  };

  if (contactsLoading || certsLoading) {
    return (
      <PageContainer maxWidth="dashboard">
        <Card>
          <LoadingState rows={4} />
        </Card>
      </PageContainer>
    );
  }

  if (contactsError || certsError) {
    return (
      <PageContainer maxWidth="dashboard">
        <ErrorState
          title="טעינת אנשי הקשר והאישורים נכשלה"
          onRetry={() => {
            void refetchContacts();
            void refetchCerts();
          }}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="אנשי קשר, ספקים ואישורים שנתיים"
        description="אלפון מחלקות, נותני שירות, ספקי חוץ ומעקב תוקף אישורים."
        meta={
          attentionCertCount > 0 ? (
            <Badge variant="warning">{attentionCertCount} אישורים דורשים טיפול או אימות</Badge>
          ) : null
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  openCreateContact(activeTab === 'departments' ? 'department' : 'vendor')
                }
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span>הוספת איש קשר / ספק</span>
              </Button>
            ) : null}
            {canAddCert ? (
              <Button type="button" size="sm" onClick={openCreateCertificate}>
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span>הוספת אישור ספק</span>
              </Button>
            ) : null}
          </div>
        }
      />

      <PageToolbar
        start={
          <>
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש לפי שם, מחלקה, ספק, טלפון, ציוד או מספר אישור..."
                aria-label="חיפוש באנשי קשר ואישורים"
                className="ps-9"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant={favoritesOnly ? 'default' : 'secondary'}
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((prev) => !prev)}
            >
              <Star
                className={
                  favoritesOnly
                    ? 'h-4 w-4 fill-current'
                    : 'h-4 w-4 text-[var(--freq-quarterly)]'
                }
                strokeWidth={1.75}
              />
              <span>מועדפים ({preferences.favoriteContactIds.length})</span>
            </Button>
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
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setTabOverride(v as 'departments' | 'vendors' | 'certificates')}
      >
        <TabsList>
          <TabsTrigger value="departments">מחלקות ({departmentContacts.length})</TabsTrigger>
          <TabsTrigger value="vendors">
            ספקים ונותני שירות ({vendorAndProviderContacts.length})
          </TabsTrigger>
          <TabsTrigger value="certificates">
            אישורי ספקים ({filteredCertificates.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="departments">
          {departmentContacts.length === 0 ? (
            <Card>
              <EmptyState icon={Users} title="לא נמצאו אנשי קשר במחלקות" />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {departmentContacts.map(renderContactCard)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="vendors" className="space-y-3">
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0" aria-label="סינון סוג ספק">
            <Button
              type="button"
              size="xs"
              variant={vendorKindFilter === 'all' ? 'default' : 'secondary'}
              onClick={() => setVendorKindFilter('all')}
            >
              הכל
            </Button>
            <Button
              type="button"
              size="xs"
              variant={vendorKindFilter === 'vendor' ? 'default' : 'secondary'}
              onClick={() => setVendorKindFilter('vendor')}
            >
              {CONTACT_KIND_LABELS.vendor}
            </Button>
            <Button
              type="button"
              size="xs"
              variant={vendorKindFilter === 'service_provider' ? 'default' : 'secondary'}
              onClick={() => setVendorKindFilter('service_provider')}
            >
              {CONTACT_KIND_LABELS.service_provider}
            </Button>
          </fieldset>

          {vendorAndProviderContacts.length === 0 ? (
            <Card>
              <EmptyState icon={Building2} title="לא נמצאו ספקים או נותני שירות תואמים" />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {vendorAndProviderContacts.map(renderContactCard)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="certificates" className="space-y-4">
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <div className="font-semibold text-foreground">
                  חלון התראת פקיעת אישורי ספקים (טווח מותר: {MIN_CERTIFICATE_ALERT_DAYS}–
                  {MAX_CERTIFICATE_ALERT_DAYS} ימים)
                </div>
                <p className="text-[length:var(--fs-secondary)] text-muted-foreground">
                  ברירת המחדל היא 45 ימים לפני תפוגה. אישור חדש לעולם אינו מסומן כמאומת ללא אימות
                  מפורש של מנהל תחום או מנהל מערכת.
                </p>
              </div>
              <form onSubmit={handleSaveAlertDays} className="flex items-center gap-2 shrink-0">
                <Input
                  type="number"
                  min={MIN_CERTIFICATE_ALERT_DAYS}
                  max={MAX_CERTIFICATE_ALERT_DAYS}
                  value={effectiveAlertDaysDraft}
                  onChange={(e) => setAlertDaysDraft(e.target.value)}
                  aria-label="חלון התראת פקיעה בימים"
                  className="mech-code w-24"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={
                    clampCertificateAlertDays(Number(effectiveAlertDaysDraft)) === alertWindowDays
                  }
                >
                  עדכון ימים
                </Button>
              </form>
            </CardContent>
          </Card>

          {!canVerify ? (
            <Alert variant="info" title="הרשאת אימות אישורי ספקים">
              אימות מפורש של אישור ספק מורשה למנהל תחום או מנהל מערכת בלבד. משתמש פעיל:{' '}
              {currentUser ? ROLE_LABELS[currentUser.role] : '—'}.
            </Alert>
          ) : null}

          {filteredCertificates.length === 0 ? (
            <Card>
              <EmptyState icon={FileBadge2} title="לא נמצאו אישורי ספקים להצגה" />
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredCertificates.map((cert) => {
                const evaluation = evaluateVendorCertificate(cert, alertWindowDays);
                return (
                  <Card key={cert.certId} className={cert.isArchived ? 'opacity-75' : undefined}>
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[length:var(--fs-card-title)] font-semibold text-foreground">
                              {cert.vendorName}
                            </span>
                            <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                              {cert.certificateNumber}
                            </TechCode>
                            {cert.isArchived ? <Badge variant="archived">בארכיון</Badge> : null}
                          </div>
                          <div className="text-[length:var(--fs-secondary)] text-foreground">
                            {cert.certificateType}
                          </div>
                        </div>

                        <Badge variant={CERT_BADGE_VARIANT[evaluation.status]}>
                          {CERTIFICATE_STATUS_LABELS[evaluation.status]}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[length:var(--fs-badge)] text-muted-foreground">
                        <span>
                          הונפק: <TechCode>{formatDisplayDate(cert.issuedIso)}</TechCode>
                        </span>
                        <span>
                          תוקף עד: <TechCode>{formatDisplayDate(cert.expiresIso)}</TechCode>
                        </span>
                        <span>
                          {evaluation.daysUntilExpiry < 0
                            ? `פג לפני ${Math.abs(evaluation.daysUntilExpiry)} ימים`
                            : `נותרו ${evaluation.daysUntilExpiry} ימים`}
                        </span>
                      </div>

                      {cert.linkedEquipmentIds && cert.linkedEquipmentIds.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cert.linkedEquipmentIds.map((eqId) => (
                            <Link
                              key={eqId}
                              to="/equipment/$id"
                              params={{id: eqId}}
                              className="inline-flex items-center rounded-[var(--radius-badge)] border border-border bg-secondary/45 px-2 py-0.5 text-[length:var(--fs-badge)] font-medium text-[var(--interactive-fg)] hover:underline"
                            >
                              <TechCode>{eqId}</TechCode>
                            </Link>
                          ))}
                        </div>
                      ) : null}

                      {cert.notes ? (
                        <p className="text-[length:var(--fs-secondary)] text-muted-foreground">
                          {cert.notes}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          {cert.verificationStatus === 'verified' && cert.verifiedBy ? (
                            <span className="inline-flex items-center gap-1.5">
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-[var(--status-success)]"
                                strokeWidth={1.75}
                              />
                              אומת ע״י {cert.verifiedBy}
                              {cert.verifiedRole ? ` (${ROLE_LABELS[cert.verifiedRole]})` : ''}
                              {cert.verifiedAtIso
                                ? ` · ${formatDisplayDate(cert.verifiedAtIso)}`
                                : ''}
                            </span>
                          ) : (
                            <span>טרם אומת — דורש אימות מפורש</span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {isAdmin ? (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => openEditCertificate(cert)}
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>עריכה</span>
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => handleToggleCertArchive(cert)}
                              >
                                {cert.isArchived ? (
                                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                                ) : (
                                  <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                                )}
                                <span>{cert.isArchived ? 'שחזור' : 'ארכיון'}</span>
                              </Button>
                            </>
                          ) : null}

                          {cert.verificationStatus !== 'verified' && !cert.isArchived ? (
                            canVerify ? (
                              <Button
                                type="button"
                                size="xs"
                                onClick={() => handleVerifyCertificate(cert.certId)}
                              >
                                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>אימות אישור ספק</span>
                              </Button>
                            ) : (
                              <Badge variant="outline">ממתין לאימות מנהל</Badge>
                            )
                          ) : null}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create / Edit Contact Dialog (Admin only) */}
      <DialogLayout
        open={contactDialogOpen}
        onOpenChange={setContactDialogOpen}
        size="lg"
        title={
          editingContact ? `עריכת איש קשר (${editingContact.name})` : 'הוספת איש קשר, נותן שירות או ספק'
        }
        description="ניהול אלפון מחלקות, נותני שירות וספקי חוץ (מנהל מערכת בלבד)."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setContactDialogOpen(false)}>
              ביטול
            </Button>
            <Button type="submit" form="contact-admin-form">
              {editingContact ? 'שמירת שינויים' : 'שמירת איש קשר'}
            </Button>
          </>
        }
      >
        <form id="contact-admin-form" onSubmit={handleSaveContact} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="סוג גורם" htmlFor="cnt-kind" required>
              <select
                id="cnt-kind"
                value={contactKind}
                onChange={(e) => setContactKind(e.target.value as ContactKind)}
                className="mech-field h-[var(--control-h-md)] w-full px-3 text-[length:var(--fs-table)]"
              >
                <option value="department">{CONTACT_KIND_LABELS.department}</option>
                <option value="service_provider">{CONTACT_KIND_LABELS.service_provider}</option>
                <option value="vendor">{CONTACT_KIND_LABELS.vendor}</option>
              </select>
            </FormField>

            <FormField label="מחלקה / שם ספק" htmlFor="cnt-org" required>
              <Input
                id="cnt-org"
                value={contactOrg}
                onChange={(e) => setContactOrg(e.target.value)}
                placeholder="לדוגמה: מחלקת הנדסה / ספק מיזוג"
              />
            </FormField>

            <FormField label="שם איש קשר / מוקד" htmlFor="cnt-name" required>
              <Input
                id="cnt-name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="שם מלא או שם מוקד..."
              />
            </FormField>

            <FormField label="תפקיד / תחום אחריות" htmlFor="cnt-role" required>
              <Input
                id="cnt-role"
                value={contactRoleTitle}
                onChange={(e) => setContactRoleTitle(e.target.value)}
                placeholder="לדוגמה: מהנדס שירות / מתאם תחזוקה"
              />
            </FormField>

            <FormField label="טלפון (לחיוג ישיר)" htmlFor="cnt-phone" required>
              <Input
                id="cnt-phone"
                className="mech-code"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="08-6000000"
              />
            </FormField>

            <FormField label="דוא״ל" htmlFor="cnt-email">
              <Input
                id="cnt-email"
                type="email"
                className="mech-code"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contact@organization.co.il"
              />
            </FormField>

            <FormField label="תחילת הסכם שירות" htmlFor="cnt-agr-start">
              <Input
                id="cnt-agr-start"
                type="date"
                className="mech-code"
                value={contactAgreementStart}
                onChange={(e) => setContactAgreementStart(e.target.value)}
              />
            </FormField>

            <FormField label="סיום הסכם שירות" htmlFor="cnt-agr-end">
              <Input
                id="cnt-agr-end"
                type="date"
                className="mech-code"
                value={contactAgreementEnd}
                onChange={(e) => setContactAgreementEnd(e.target.value)}
              />
            </FormField>
          </div>

          <div className="space-y-1.5">
            <div className="text-[length:var(--fs-secondary)] font-medium text-foreground">
              שיוך לפריטי ציוד ({contactLinkedEqIds.length} נבחרו)
            </div>
            <div className="max-h-32 overflow-y-auto rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-2">
              <div className="flex flex-wrap gap-1.5">
                {activeEquipment.map((eq) => {
                  const selected = contactLinkedEqIds.includes(eq.eqId);
                  return (
                    <Button
                      key={eq.eqId}
                      type="button"
                      size="xs"
                      variant={selected ? 'default' : 'secondary'}
                      onClick={() =>
                        setContactLinkedEqIds((prev) =>
                          prev.includes(eq.eqId)
                            ? prev.filter((id) => id !== eq.eqId)
                            : [...prev, eq.eqId],
                        )
                      }
                    >
                      <TechCode>{eq.eqId}</TechCode>
                      <span className="max-w-[120px] truncate">{eq.name}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>

          <FormField label="הערות" htmlFor="cnt-notes">
            <Textarea
              id="cnt-notes"
              value={contactNotes}
              onChange={(e) => setContactNotes(e.target.value)}
              placeholder="שעות מענה, SLA או הערות תיאום..."
            />
          </FormField>
        </form>
      </DialogLayout>

      {/* Add / Edit Vendor Certificate Dialog */}
      <DialogLayout
        open={certDialogOpen}
        onOpenChange={setCertDialogOpen}
        title={
          editingCert
            ? `עריכת אישור ספק (${editingCert.certificateNumber})`
            : 'הוספת אישור ספק שנתי'
        }
        description="אישור חדש נשמר בסטטוס ״ממתין לאימות״ ואינו מסומן כמאומת עד לאימות מפורש."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setCertDialogOpen(false)}>
              ביטול
            </Button>
            <Button type="submit" form="add-vendor-cert-form">
              {editingCert ? 'שמירת שינויים' : 'שמירת אישור'}
            </Button>
          </>
        }
      >
        <form id="add-vendor-cert-form" onSubmit={handleSaveCertificate} className="space-y-4">
          <FormField label="שיוך לספק / נותן שירות קיים (אופציונלי)" htmlFor="cert-contact">
            <select
              id="cert-contact"
              value={certContactId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCertContactId(nextId);
                const found = contacts.find((c) => c.contactId === nextId);
                if (found) {
                  setVendorName(found.departmentOrVendor);
                }
              }}
              className="mech-field h-[var(--control-h-md)] w-full px-3 text-[length:var(--fs-table)]"
            >
              <option value="">ללא שיוך לרשומת איש קשר</option>
              {contacts
                .filter((c) => !c.isArchived && c.kind !== 'department')
                .map((c) => (
                  <option key={c.contactId} value={c.contactId}>
                    {c.departmentOrVendor} — {c.name}
                  </option>
                ))}
            </select>
          </FormField>

          <FormField label="שם ספק" htmlFor="cert-vendor" required>
            <Input
              id="cert-vendor"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="לדוגמה: ספק שירות טכני"
            />
          </FormField>

          <FormField label="סוג אישור" htmlFor="cert-type" required>
            <Input
              id="cert-type"
              value={certType}
              onChange={(e) => setCertType(e.target.value)}
              placeholder="לדוגמה: אישור שנתי לשירות ותחזוקה"
            />
          </FormField>

          <FormField label="מספר אישור" htmlFor="cert-number" required>
            <Input
              id="cert-number"
              className="mech-code"
              value={certNumber}
              onChange={(e) => setCertNumber(e.target.value)}
              placeholder="VND-2026-0000"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="תאריך הנפקה" htmlFor="cert-issued" required>
              <Input
                id="cert-issued"
                type="date"
                className="mech-code"
                value={issuedIso}
                onChange={(e) => setIssuedIso(e.target.value)}
              />
            </FormField>
            <FormField label="תאריך תפוגה" htmlFor="cert-expires" required>
              <Input
                id="cert-expires"
                type="date"
                className="mech-code"
                value={expiresIso}
                onChange={(e) => setExpiresIso(e.target.value)}
              />
            </FormField>
          </div>

          <div className="space-y-1.5">
            <div className="text-[length:var(--fs-secondary)] font-medium text-foreground">
              שיוך לציוד ({certLinkedEqIds.length} נבחרו)
            </div>
            <div className="max-h-28 overflow-y-auto rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-2">
              <div className="flex flex-wrap gap-1.5">
                {activeEquipment.map((eq) => {
                  const selected = certLinkedEqIds.includes(eq.eqId);
                  return (
                    <Button
                      key={eq.eqId}
                      type="button"
                      size="xs"
                      variant={selected ? 'default' : 'secondary'}
                      onClick={() =>
                        setCertLinkedEqIds((prev) =>
                          prev.includes(eq.eqId)
                            ? prev.filter((id) => id !== eq.eqId)
                            : [...prev, eq.eqId],
                        )
                      }
                    >
                      <TechCode>{eq.eqId}</TechCode>
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>

          <FormField label="הערות" htmlFor="cert-notes">
            <Textarea
              id="cert-notes"
              value={certNotes}
              onChange={(e) => setCertNotes(e.target.value)}
              placeholder="הערות תיעוד לאישור הספק..."
            />
          </FormField>
        </form>
      </DialogLayout>
    </PageContainer>
  );
}
