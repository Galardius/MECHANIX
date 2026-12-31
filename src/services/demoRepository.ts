import {catalogSummary, lookupCode, matchesEquipment} from '@shared/domain/equipmentCatalog';
import {equipmentCatalogSchema} from '@shared/schemas/equipment';
import {diffDaysIso, getTodayIso} from '@shared/domain/clock';
import {evaluateVendorCertificate} from '@shared/domain/vendorCertificates';
import type {
  ContactPreview,
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  DashboardSummary,
  DemoUser,
  DepartmentLocationSummary,
  EquipmentDetailSummary,
  EquipmentFamilySummary,
  EquipmentRecord,
  GlobalSearchResultGroup,
  InspectionTemplate,
  KnowledgeEntry,
  MaintenanceScheduleRecord,
  ManagedCategoryRecord,
  ManagedLocationRecord,
  NotificationPreferences,
  OperationalAlert,
  OperationalTask,
  ReturnToServiceRecord,
  SignedInspectionLogEntry,
  TaskTimeRange,
  TechnicalDocumentRecord,
  TeamMemberSummary,
  UpcomingInspectionPreview,
  VendorCertificateRecord,
} from '@shared/types/domain';
import type {
  EquipmentFormValues,
  ManagedCategoryFormValues,
  ManagedLocationFormValues,
} from '@shared/schemas/equipment';
import type {MaintenanceScheduleFormValues} from '@shared/schemas/maintenance';
import type {
  ContactFormValues,
  CorrectiveActionUpdateValues,
  InspectionTemplateFormValues,
  KnowledgeEntryFormValues,
} from '@shared/schemas/operations';
import type {
  NotificationPreferencesValues,
  TechnicalDocumentFormValues,
} from '@shared/schemas/documents';
import type {ImportEntityType, ImportValidationPreview} from '@shared/domain/dataImport';
import type {BackupRestorePreview, DemoBackupEnvelope} from '@shared/domain/demoBackup';
import {DEMO_USERS} from './demoFixtures';
import {demoOperationalStore} from './demoOperationalStore';
import type {
  CreateCorrectiveActionInput,
  MechanixDataService,
  ServiceActionResult,
  SubmitSignedInspectionInput,
  VendorCertificateInput,
} from './types';

function matchesTaskRange(dueIso: string, range: TaskTimeRange, todayIso: string): boolean {
  const diff = diffDaysIso(todayIso, dueIso);
  switch (range) {
    case 'today':
      return diff <= 0;
    case 'week':
      return diff <= 7;
    case 'month':
      return diff <= 31;
    case 'year':
      return diff <= 365;
  }
}

export class DemoMechanixService implements MechanixDataService {
  async getDashboardSummary(): Promise<DashboardSummary> {
    const [todayTasks, weekTasks, monthTasks, equipment, upcoming, alerts, certData, signed] =
      await Promise.all([
        this.getTasksByRange('today'),
        this.getTasksByRange('week'),
        this.getTasksByRange('month'),
        this.getEquipmentList(),
        this.getUpcomingInspections(),
        this.getOperationalAlerts(),
        this.getVendorCertificates({includeArchived: false}),
        this.getSignedInspections(),
      ]);
    const activeEquipment = equipment.filter((e) => e.status !== 'archived');
    const activeUnitsTotal = activeEquipment.reduce((sum, item) => sum + item.quantity, 0);
    const certAttentionCount = certData.items.filter(
      (cert) => evaluateVendorCertificate(cert, certData.alertWindowDays).requiresAttention,
    ).length;

    return {
      todayTasksCount: todayTasks.length,
      weekTasksCount: weekTasks.length,
      monthTasksCount: monthTasks.length,
      activeEquipmentCount: activeEquipment.length,
      activeUnitsTotal,
      signedInspectionsCount: signed.length,
      certAttentionCount,
      upcomingInspections: upcoming,
      operationalAlerts: alerts,
    };
  }

  async getDemoUsers(): Promise<readonly DemoUser[]> {
    return DEMO_USERS;
  }

  async getTeamMembers(): Promise<readonly TeamMemberSummary[]> {
    return DEMO_USERS.map(({userId, fullName, role}) => ({userId, fullName, role}));
  }

  async getEquipmentList(): Promise<readonly EquipmentRecord[]> {
    return equipmentCatalogSchema.parse(demoOperationalStore.getEquipmentWithOverrides());
  }

  async getEquipmentById(eqId: string): Promise<EquipmentRecord | null> {
    const all = await this.getEquipmentList();
    return all.find((item) => item.eqId === eqId) ?? null;
  }

  async getEquipmentDetailSummary(eqId: string): Promise<EquipmentDetailSummary | null> {
    const eq = await this.getEquipmentById(eqId);
    if (!eq) return null;
    const [schedules, signedInspections, correctiveActions, rtsLog, knowledgeEntries, contacts] =
      await Promise.all([
        this.getMaintenanceSchedules({includeArchived: false}),
        this.getSignedInspections(),
        this.getCorrectiveActions(),
        this.getReturnToServiceLog(),
        this.getKnowledgeEntries({includeArchived: false}),
        this.getContactsPreview({includeArchived: false}),
      ]);
    return {
      equipment: eq,
      schedules: schedules.filter((s) => s.eqId === eq.eqId),
      signedInspections: signedInspections.filter((i) => i.eqId === eq.eqId),
      correctiveActions: correctiveActions.filter((a) => a.eqId === eq.eqId),
      returnToServiceLog: rtsLog.filter((r) => r.eqId === eq.eqId),
      knowledgeEntries: knowledgeEntries.filter(
        (k) =>
          k.linkedEquipmentIds?.includes(eq.eqId) ||
          (k.equipmentFamily && k.equipmentFamily === eq.family),
      ),
      contacts: contacts.filter(
        (c) =>
          c.linkedEquipmentIds?.includes(eq.eqId) ||
          c.departmentOrVendor === eq.location.department,
      ),
    };
  }

  async getEquipmentFamilies(): Promise<readonly EquipmentFamilySummary[]> {
    return catalogSummary(await this.getEquipmentList()).families;
  }

  async getDepartmentsSummary(): Promise<readonly DepartmentLocationSummary[]> {
    return catalogSummary(await this.getEquipmentList()).departments;
  }

  async getManagedLocations(): Promise<readonly ManagedLocationRecord[]> {
    return demoOperationalStore.getManagedLocations();
  }

  async getManagedCategories(): Promise<readonly ManagedCategoryRecord[]> {
    return demoOperationalStore.getManagedCategories();
  }

  async getMaintenanceSchedules(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly MaintenanceScheduleRecord[]> {
    return demoOperationalStore.getMaintenanceSchedules(options);
  }

  async getTasksByRange(range: TaskTimeRange): Promise<readonly OperationalTask[]> {
    const today = getTodayIso();
    const equipment = await this.getEquipmentList();
    const activeEqIds = new Set(
      equipment.filter((eq) => eq.status !== 'archived').map((eq) => eq.eqId),
    );

    const dynamicActions = demoOperationalStore
      .getState()
      .correctiveActions.filter((action) => action.status !== 'closed')
      .map(
        (action): OperationalTask => ({
          taskId: action.actionId,
          title: action.title,
          eqId: action.eqId,
          eqName: action.eqName,
          locationLabel: action.locationLabel,
          dueIso: action.dueIso,
          status: action.status,
          assigneeName: action.assigneeName,
          source: 'corrective_action',
        }),
      );

    const plannedTasks = demoOperationalStore
      .getMaintenanceSchedules({includeArchived: false})
      .filter((sched) => activeEqIds.has(sched.eqId))
      .map(
        (sched): OperationalTask => ({
          taskId: `PLAN-${sched.schedId}`,
          title: sched.title,
          eqId: sched.eqId,
          eqName: sched.eqName,
          locationLabel: [sched.building, sched.department].filter(Boolean).join(' · '),
          dueIso: sched.nextDueIso,
          status: 'open',
          frequency: sched.frequency,
          isExternalVendor: sched.isExternalVendor,
          assigneeName: sched.isExternalVendor ? 'גורם חוץ' : 'צוות פנימי',
          source: 'maintenance_plan',
        }),
      );

    return [...dynamicActions, ...plannedTasks]
      .filter((task) => matchesTaskRange(task.dueIso, range, today))
      .sort((a, b) => a.dueIso.localeCompare(b.dueIso));
  }

  async getCorrectiveActions(): Promise<readonly CorrectiveActionRecord[]> {
    return demoOperationalStore.getState().correctiveActions;
  }

  async getReturnToServiceLog(): Promise<readonly ReturnToServiceRecord[]> {
    return demoOperationalStore.getState().returnToServiceLog;
  }

  async getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]> {
    const equipment = await this.getEquipmentList();
    const activeEqIds = new Set(
      equipment.filter((eq) => eq.status !== 'archived').map((eq) => eq.eqId),
    );

    return demoOperationalStore
      .getMaintenanceSchedules({includeArchived: false})
      .filter((sched) => activeEqIds.has(sched.eqId))
      .sort((a, b) => a.nextDueIso.localeCompare(b.nextDueIso))
      .map(
        (sched): UpcomingInspectionPreview => ({
          schedId: sched.schedId,
          eqId: sched.eqId,
          eqName: sched.eqName,
          locationLabel: [sched.building, sched.department].filter(Boolean).join(' · '),
          dueIso: sched.nextDueIso,
          frequency: sched.frequency,
          isExternalVendor: sched.isExternalVendor,
          policy: sched.policy,
        }),
      );
  }

  async getOperationalAlerts(): Promise<readonly OperationalAlert[]> {
    return demoOperationalStore.getState().alerts;
  }

  async getDemoInspectionTemplates(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly InspectionTemplate[]> {
    return demoOperationalStore.getInspectionTemplates(options);
  }

  async getSignedInspections(): Promise<readonly SignedInspectionLogEntry[]> {
    return demoOperationalStore.getState().signedInspections;
  }

  async getKnowledgeEntries(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly KnowledgeEntry[]> {
    return demoOperationalStore.getKnowledgeEntries(options);
  }

  async getContactsPreview(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly ContactPreview[]> {
    return demoOperationalStore.getContacts(options);
  }

  async getVendorCertificates(options?: {readonly includeArchived?: boolean}): Promise<{
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  }> {
    return demoOperationalStore.getVendorCertificates(options);
  }

  async getTechnicalDocuments(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly TechnicalDocumentRecord[]> {
    return demoOperationalStore.getTechnicalDocuments(options);
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    return demoOperationalStore.getNotificationPreferences();
  }

  async searchGlobal(query: string): Promise<GlobalSearchResultGroup> {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return {equipment: [], knowledge: [], contacts: [], documents: []};
    }

    const equipment = (await this.getEquipmentList()).filter(
      (item) => item.status !== 'archived' && matchesEquipment(item, normalized),
    );

    const knowledge = (await this.getKnowledgeEntries({includeArchived: false})).filter((doc) => {
      const haystack = [
        doc.code,
        doc.errorCode ?? '',
        doc.title,
        doc.summary,
        doc.relatedModel ?? '',
        doc.parts ?? '',
        doc.partsNote ?? '',
        doc.equipmentFamily ?? '',
        ...(doc.symptoms ?? []),
        ...(doc.possibleCauses ?? []),
        ...(doc.documentReferences ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });

    const contacts = (await this.getContactsPreview({includeArchived: false})).filter((contact) => {
      const haystack = [
        contact.name,
        contact.roleTitle,
        contact.departmentOrVendor,
        contact.phone,
        contact.email ?? '',
        contact.notes ?? '',
        ...(contact.linkedEquipmentIds ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });

    const documents = (await this.getTechnicalDocuments({includeArchived: false})).filter((doc) => {
      const haystack = [
        doc.docId,
        doc.title,
        doc.referenceCode ?? '',
        doc.version,
        doc.supplierName ?? '',
        doc.description ?? '',
        doc.fileName ?? '',
        ...(doc.linkedEquipmentIds ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });

    return {equipment, knowledge, contacts, documents};
  }

  async findEquipmentByQrCode(code: string): Promise<readonly EquipmentRecord[]> {
    return lookupCode(await this.getEquipmentList(), code);
  }

  // --- Mutations ---

  async createEquipment(
    actor: DemoUser,
    input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return demoOperationalStore.createEquipment(actor, input);
  }

  async updateEquipment(
    actor: DemoUser,
    eqId: string,
    input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return demoOperationalStore.updateEquipment(actor, eqId, input);
  }

  async archiveEquipment(
    actor: DemoUser,
    eqId: string,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return demoOperationalStore.archiveEquipment(actor, eqId);
  }

  async restoreEquipment(
    actor: DemoUser,
    eqId: string,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return demoOperationalStore.restoreEquipment(actor, eqId);
  }

  async createLocation(
    actor: DemoUser,
    input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return demoOperationalStore.createLocation(actor, input);
  }

  async updateLocation(
    actor: DemoUser,
    locationId: string,
    input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return demoOperationalStore.updateLocation(actor, locationId, input);
  }

  async setLocationArchived(
    actor: DemoUser,
    locationId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return demoOperationalStore.setLocationArchived(actor, locationId, isArchived);
  }

  async createCategory(
    actor: DemoUser,
    input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return demoOperationalStore.createCategory(actor, input);
  }

  async updateCategory(
    actor: DemoUser,
    categoryId: string,
    input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return demoOperationalStore.updateCategory(actor, categoryId, input);
  }

  async setCategoryArchived(
    actor: DemoUser,
    categoryId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return demoOperationalStore.setCategoryArchived(actor, categoryId, isArchived);
  }

  async createMaintenanceSchedule(
    actor: DemoUser,
    input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return demoOperationalStore.createMaintenanceSchedule(actor, input);
  }

  async updateMaintenanceSchedule(
    actor: DemoUser,
    schedId: string,
    input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return demoOperationalStore.updateMaintenanceSchedule(actor, schedId, input);
  }

  async setMaintenanceScheduleArchived(
    actor: DemoUser,
    schedId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return demoOperationalStore.setMaintenanceScheduleArchived(actor, schedId, isArchived);
  }

  async createInspectionTemplate(
    actor: DemoUser,
    input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return demoOperationalStore.createInspectionTemplate(actor, input);
  }

  async updateInspectionTemplate(
    actor: DemoUser,
    templateId: string,
    input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return demoOperationalStore.updateInspectionTemplate(actor, templateId, input);
  }

  async setInspectionTemplateArchived(
    actor: DemoUser,
    templateId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return demoOperationalStore.setInspectionTemplateArchived(actor, templateId, isArchived);
  }

  async submitSignedInspection(
    input: SubmitSignedInspectionInput,
  ): Promise<ServiceActionResult<SignedInspectionLogEntry>> {
    return demoOperationalStore.submitSignedInspection(input);
  }

  async createCorrectiveAction(
    actor: DemoUser,
    input: CreateCorrectiveActionInput,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return demoOperationalStore.createCorrectiveAction(actor, input);
  }

  async updateCorrectiveAction(
    actor: DemoUser,
    actionId: string,
    input: CorrectiveActionUpdateValues,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return demoOperationalStore.updateCorrectiveAction(actor, actionId, input);
  }

  async advanceCorrectiveActionStatus(
    actor: DemoUser,
    actionId: string,
    nextStatus: Exclude<CorrectiveActionStatus, 'closed'>,
    note?: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return demoOperationalStore.advanceCorrectiveActionStatus(actor, actionId, nextStatus, note);
  }

  async approveCorrectiveActionClosure(
    actor: DemoUser,
    actionId: string,
    closureNote: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return demoOperationalStore.approveCorrectiveActionClosure(actor, actionId, closureNote);
  }

  async authorizeReturnToService(
    actor: DemoUser,
    eqId: string,
    rationale: string,
  ): Promise<ServiceActionResult<ReturnToServiceRecord>> {
    return demoOperationalStore.authorizeReturnToService(actor, eqId, rationale);
  }

  async markAlertRead(alertId: string): Promise<readonly OperationalAlert[]> {
    return demoOperationalStore.markAlertRead(alertId);
  }

  async markAllAlertsRead(): Promise<void> {
    demoOperationalStore.markAllAlertsRead();
  }

  async addKnowledgeEntry(
    actor: DemoUser,
    input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return demoOperationalStore.addKnowledgeEntry(actor, input);
  }

  async updateKnowledgeEntry(
    actor: DemoUser,
    docId: string,
    input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return demoOperationalStore.updateKnowledgeEntry(actor, docId, input);
  }

  async setKnowledgeEntryArchived(
    actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return demoOperationalStore.setKnowledgeEntryArchived(actor, docId, isArchived);
  }

  async createContact(
    actor: DemoUser,
    input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return demoOperationalStore.createContact(actor, input);
  }

  async updateContact(
    actor: DemoUser,
    contactId: string,
    input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return demoOperationalStore.updateContact(actor, contactId, input);
  }

  async setContactArchived(
    actor: DemoUser,
    contactId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return demoOperationalStore.setContactArchived(actor, contactId, isArchived);
  }

  async setCertificateAlertDays(days: number): Promise<number> {
    return demoOperationalStore.setCertificateAlertDays(days);
  }

  async addVendorCertificate(
    actor: DemoUser,
    input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return demoOperationalStore.addVendorCertificate(actor, input);
  }

  async updateVendorCertificate(
    actor: DemoUser,
    certId: string,
    input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return demoOperationalStore.updateVendorCertificate(actor, certId, input);
  }

  async setVendorCertificateArchived(
    actor: DemoUser,
    certId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return demoOperationalStore.setVendorCertificateArchived(actor, certId, isArchived);
  }

  async verifyVendorCertificate(
    actor: DemoUser,
    certId: string,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return demoOperationalStore.verifyVendorCertificate(actor, certId);
  }

  async createTechnicalDocument(
    actor: DemoUser,
    input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return demoOperationalStore.createTechnicalDocument(actor, input);
  }

  async updateTechnicalDocument(
    actor: DemoUser,
    docId: string,
    input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return demoOperationalStore.updateTechnicalDocument(actor, docId, input);
  }

  async setTechnicalDocumentArchived(
    actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return demoOperationalStore.setTechnicalDocumentArchived(actor, docId, isArchived);
  }

  async updateNotificationPreferences(
    actor: DemoUser,
    input: NotificationPreferencesValues,
  ): Promise<ServiceActionResult<NotificationPreferences>> {
    return demoOperationalStore.updateNotificationPreferences(actor, input);
  }

  async executeAtomicImport(
    actor: DemoUser,
    preview: ImportValidationPreview,
  ): Promise<
    ServiceActionResult<{
      readonly entity: ImportEntityType;
      readonly importedCount: number;
      readonly executedAtIso: string;
    }>
  > {
    return demoOperationalStore.executeAtomicImport(actor, preview);
  }

  async exportDemoBackup(actor: DemoUser): Promise<ServiceActionResult<DemoBackupEnvelope>> {
    return demoOperationalStore.exportDemoBackup(actor);
  }

  async previewDemoBackupRestore(
    actor: DemoUser,
    rawJson: string,
  ): Promise<ServiceActionResult<BackupRestorePreview>> {
    return demoOperationalStore.previewDemoBackupRestore(actor, rawJson);
  }

  async restoreDemoBackupAtomic(
    actor: DemoUser,
    rawJson: string,
  ): Promise<
    ServiceActionResult<{
      readonly preRestoreBackup: DemoBackupEnvelope;
      readonly restoredEnvelope: DemoBackupEnvelope;
    }>
  > {
    return demoOperationalStore.restoreDemoBackupAtomic(actor, rawJson);
  }

  async resetDemoDataAuthorized(actor: DemoUser): Promise<
    ServiceActionResult<{
      readonly preResetBackup: DemoBackupEnvelope;
    }>
  > {
    return demoOperationalStore.resetDemoDataAuthorized(actor);
  }
}

export const mechanixService: MechanixDataService = new DemoMechanixService();
