import {
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/**
 * Initial modular Drizzle SQLite/D1 schema (Stage 3 development draft).
 * NOT applied to production and contains NO real operational data.
 */

export const units = sqliteTable(
  'units',
  {
    unitId: text('unit_id').primaryKey(),
    name: text('name').notNull(),
    code: text('code').notNull(),
    isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('units_code_unique').on(table.code)],
);

export const roles = sqliteTable('roles', {
  roleId: text('role_id').primaryKey(), // 'admin' | 'manager' | 'technician' | 'viewer'
  label: text('label').notNull(),
  isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const rolePermissions = sqliteTable(
  'role_permissions',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => roles.roleId, {onDelete: 'cascade'}),
    permissionKey: text('permission_key').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    primaryKey({columns: [table.roleId, table.permissionKey]}),
    index('role_permissions_role_idx').on(table.roleId),
  ],
);

export const users = sqliteTable(
  'users',
  {
    userId: text('user_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    roleId: text('role_id')
      .notNull()
      .references(() => roles.roleId, {onDelete: 'restrict'}),
    username: text('username').notNull(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    phone: text('phone'),
    /** Opaque reference for future external IdP or password hash adapter (never store plaintext) */
    identitySubject: text('identity_subject'),
    isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('users_username_unique').on(table.username),
    uniqueIndex('users_identity_subject_unique').on(table.identitySubject),
    index('users_unit_idx').on(table.unitId),
    index('users_role_idx').on(table.roleId),
  ],
);

/**
 * Provider-scoped external identity mappings (multi-IdP ready: Clerk, future corporate OIDC/SAML).
 * Prevents cross-provider/cross-instance subject collisions and forbids automatic email linking.
 * Each mapping must be explicitly provisioned by an authorized administrator.
 */
export const userIdentities = sqliteTable(
  'user_identities',
  {
    identityId: text('identity_id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'cascade'}),
    providerId: text('provider_id').notNull(),
    /** Normalized issuer URL (trimmed, no trailing slash) */
    issuer: text('issuer').notNull(),
    /** Provider-scoped subject (`sub` claim) */
    subject: text('subject').notNull(),
    mappedByUserId: text('mapped_by_user_id').references(() => users.userId, {onDelete: 'set null'}),
    isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('user_identities_issuer_subject_unique').on(table.issuer, table.subject),
    uniqueIndex('user_identities_provider_issuer_subject_unique').on(
      table.providerId,
      table.issuer,
      table.subject,
    ),
    index('user_identities_user_idx').on(table.userId),
  ],
);

export const sessions = sqliteTable(
  'sessions',
  {
    sessionId: text('session_id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'cascade'}),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    /** SHA-256 hex hash of opaque session token; raw token is never stored in DB */
    tokenHash: text('token_hash').notNull(),
    csrfTokenHash: text('csrf_token_hash').notNull(),
    /** Optional provider metadata used for synchronization and anti-replay after revocation */
    identityProviderId: text('identity_provider_id'),
    identityIssuer: text('identity_issuer'),
    /** SHA-256 hex hash of `${issuer}\0${providerSessionId}`; never stores raw IdP tokens */
    providerSessionHash: text('provider_session_hash'),
    revocationReason: text('revocation_reason'),
    expiresAt: text('expires_at').notNull(),
    idleExpiresAt: text('idle_expires_at').notNull(),
    revokedAt: text('revoked_at'),
    lastSeenAt: text('last_seen_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    index('sessions_user_idx').on(table.userId),
    index('sessions_expires_idx').on(table.expiresAt),
    index('sessions_provider_session_idx').on(table.providerSessionHash),
  ],
);

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    auditId: text('audit_id').primaryKey(),
    actorUserId: text('actor_user_id').references(() => users.userId, {onDelete: 'set null'}),
    actorUnitId: text('actor_unit_id').references(() => units.unitId, {onDelete: 'set null'}),
    requestId: text('request_id').notNull(),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    outcome: text('outcome').notNull(), // 'allowed' | 'denied' | 'success' | 'error'
    metadataJson: text('metadata_json'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorUserId),
    index('audit_logs_resource_idx').on(table.resourceType, table.resourceId),
    index('audit_logs_created_idx').on(table.createdAt),
    index('audit_logs_unit_idx').on(table.actorUnitId),
  ],
);

export const locations = sqliteTable(
  'locations',
  {
    locationId: text('location_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    building: text('building').notNull(),
    floor: text('floor'),
    department: text('department').notNull(),
    room: text('room'),
    isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('locations_unit_location_unique').on(table.unitId, table.locationId),
    index('locations_unit_idx').on(table.unitId),
    index('locations_building_dept_idx').on(table.building, table.department),
  ],
);

export const equipmentCategories = sqliteTable(
  'equipment_categories',
  {
    categoryId: text('category_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    name: text('name').notNull(),
    description: text('description'),
    isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('equipment_categories_unit_category_unique').on(table.unitId, table.categoryId),
    uniqueIndex('equipment_categories_unit_name_unique').on(table.unitId, table.name),
    index('equipment_categories_unit_idx').on(table.unitId),
  ],
);

export const equipment = sqliteTable(
  'equipment',
  {
    eqId: text('eq_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    categoryId: text('category_id').notNull(),
    locationId: text('location_id').notNull(),
    name: text('name').notNull(),
    family: text('family').notNull(),
    recordKind: text('record_kind').notNull().default('individual'), // 'individual' | 'group'
    quantity: integer('quantity').notNull().default(1),
    manufacturer: text('manufacturer'),
    model: text('model'),
    serialNumber: text('serial_number'),
    assetNumber: text('asset_number'),
    qrCode: text('qr_code'),
    status: text('status').notNull().default('active'), // 'active' | 'maintenance' | 'down' | 'archived'
    isUnscheduled: integer('is_unscheduled', {mode: 'boolean'}).notNull().default(true),
    unscheduledReason: text('unscheduled_reason'),
    isActive: integer('is_active', {mode: 'boolean'}).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'equipment_unit_category_fk',
      columns: [table.unitId, table.categoryId],
      foreignColumns: [equipmentCategories.unitId, equipmentCategories.categoryId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'equipment_unit_location_fk',
      columns: [table.unitId, table.locationId],
      foreignColumns: [locations.unitId, locations.locationId],
    }).onDelete('restrict'),
    uniqueIndex('equipment_unit_qr_unique').on(table.unitId, table.qrCode),
    uniqueIndex('equipment_unit_serial_unique').on(table.unitId, table.serialNumber),
    uniqueIndex('equipment_unit_asset_unique').on(table.unitId, table.assetNumber),
    index('equipment_unit_idx').on(table.unitId),
    index('equipment_category_idx').on(table.categoryId),
    index('equipment_location_idx').on(table.locationId),
    index('equipment_status_idx').on(table.status),
  ],
);

/**
 * Batch 5A — Core Pilot Tables (unit-scoped; additive migration 0003).
 */

export const maintenanceSchedules = sqliteTable(
  'maintenance_schedules',
  {
    schedId: text('sched_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    eqId: text('eq_id')
      .notNull()
      .references(() => equipment.eqId, {onDelete: 'restrict'}),
    title: text('title').notNull(),
    frequency: text('frequency').notNull(), // 'monthly' | 'quarterly' | 'annual' | 'exceptional'
    policy: text('policy').notNull().default('fixed_calendar'), // 'fixed_calendar' | 'floating'
    isExternalVendor: integer('is_external_vendor', {mode: 'boolean'}).notNull().default(false),
    anchorIso: text('anchor_iso').notNull(),
    nextDueIso: text('next_due_iso').notNull(),
    lastCompletedIso: text('last_completed_iso'),
    templateNote: text('template_note'),
    isArchived: integer('is_archived', {mode: 'boolean'}).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('maintenance_schedules_unit_eq_archived_idx').on(
      table.unitId,
      table.eqId,
      table.isArchived,
    ),
    index('maintenance_schedules_unit_due_idx').on(table.unitId, table.nextDueIso),
  ],
);

export const inspectionTemplates = sqliteTable(
  'inspection_templates',
  {
    templateId: text('template_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    title: text('title').notNull(),
    model: text('model').notNull(), // 'single_equipment' | 'fleet_round'
    equipmentFamily: text('equipment_family'),
    version: integer('version').notNull().default(1),
    /** JSON payload storing {requireNaJustification: boolean, items: InspectionTemplateItem[]} */
    itemsJson: text('items_json').notNull(),
    isArchived: integer('is_archived', {mode: 'boolean'}).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('inspection_templates_unit_idx').on(table.unitId),
    index('inspection_templates_unit_archived_idx').on(table.unitId, table.isArchived),
  ],
);

/**
 * Append-only record of explicitly signed inspections.
 * Intentionally contains NO circular corrective_action_id column;
 * corrective_actions.source_inspection_id holds the unidirectional link.
 */
export const signedInspections = sqliteTable(
  'signed_inspections',
  {
    inspectionId: text('inspection_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    eqId: text('eq_id')
      .notNull()
      .references(() => equipment.eqId, {onDelete: 'restrict'}),
    templateId: text('template_id')
      .notNull()
      .references(() => inspectionTemplates.templateId, {onDelete: 'restrict'}),
    schedId: text('sched_id').references(() => maintenanceSchedules.schedId, {onDelete: 'set null'}),
    templateTitleSnapshot: text('template_title_snapshot').notNull(),
    templateVersion: integer('template_version').notNull(),
    inspectionDate: text('inspection_date').notNull(),
    technicianUserId: text('technician_user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'restrict'}),
    signatureName: text('signature_name').notNull(),
    result: text('result').notNull(), // 'passed' | 'passed_with_issues'
    signatureStatus: text('signature_status').notNull().default('signed_and_filed'),
    failedItemsCount: integer('failed_items_count').notNull().default(0),
    itemsSnapshotJson: text('items_snapshot_json').notNull(),
    generalNotes: text('general_notes'),
    signedAt: text('signed_at').notNull(),
  },
  (table) => [
    index('signed_inspections_unit_signed_idx').on(table.unitId, table.signedAt),
    index('signed_inspections_unit_eq_idx').on(table.unitId, table.eqId),
  ],
);

export const correctiveActions = sqliteTable(
  'corrective_actions',
  {
    actionId: text('action_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    eqId: text('eq_id')
      .notNull()
      .references(() => equipment.eqId, {onDelete: 'restrict'}),
    sourceInspectionId: text('source_inspection_id').references(
      () => signedInspections.inspectionId,
      {onDelete: 'set null'},
    ),
    title: text('title').notNull(),
    description: text('description').notNull(),
    severity: text('severity').notNull(), // 'high' | 'medium' | 'low'
    status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'pending_approval' | 'closed'
    dueIso: text('due_iso').notNull(),
    reportedByUserId: text('reported_by_user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'restrict'}),
    assigneeName: text('assignee_name').notNull(),
    resolutionNotes: text('resolution_notes'),
    closedByUserId: text('closed_by_user_id').references(() => users.userId, {onDelete: 'set null'}),
    closedAt: text('closed_at'),
    linkedAlertId: text('linked_alert_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('corrective_actions_unit_status_idx').on(table.unitId, table.status),
    index('corrective_actions_unit_eq_idx').on(table.unitId, table.eqId),
    index('corrective_actions_source_insp_idx').on(table.sourceInspectionId),
  ],
);

/**
 * Append-only audit trail for corrective action lifecycle updates.
 */
export const correctiveActionHistory = sqliteTable(
  'corrective_action_history',
  {
    historyId: text('history_id').primaryKey(),
    actionId: text('action_id')
      .notNull()
      .references(() => correctiveActions.actionId, {onDelete: 'cascade'}),
    actorUserId: text('actor_user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'restrict'}),
    actorRole: text('actor_role').notNull(),
    actionLabel: text('action_label').notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('corrective_action_history_action_idx').on(table.actionId, table.createdAt),
  ],
);

/**
 * Append-only record of explicit, authorized Return to Service decisions.
 */
export const returnToServiceLogs = sqliteTable(
  'return_to_service_logs',
  {
    rtsId: text('rts_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    eqId: text('eq_id')
      .notNull()
      .references(() => equipment.eqId, {onDelete: 'restrict'}),
    previousStatus: text('previous_status').notNull(), // 'maintenance' | 'down'
    newStatus: text('new_status').notNull().default('active'),
    authorizedByUserId: text('authorized_by_user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'restrict'}),
    authorizedRole: text('authorized_role').notNull(),
    reason: text('reason').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('return_to_service_logs_unit_created_idx').on(table.unitId, table.createdAt),
    index('return_to_service_logs_unit_eq_idx').on(table.unitId, table.eqId),
  ],
);

export const operationalAlerts = sqliteTable(
  'operational_alerts',
  {
    alertId: text('alert_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    severity: text('severity').notNull(), // 'error' | 'warning' | 'info'
    title: text('title').notNull(),
    detail: text('detail').notNull(),
    targetRoute: text('target_route').notNull(),
    eqId: text('eq_id').references(() => equipment.eqId, {onDelete: 'set null'}),
    sourceActionId: text('source_action_id').references(() => correctiveActions.actionId, {
      onDelete: 'set null',
    }),
    isResolved: integer('is_resolved', {mode: 'boolean'}).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('operational_alerts_unit_resolved_idx').on(
      table.unitId,
      table.isResolved,
      table.createdAt,
    ),
    index('operational_alerts_source_action_idx').on(table.sourceActionId),
  ],
);

export const alertReads = sqliteTable(
  'alert_reads',
  {
    alertId: text('alert_id')
      .notNull()
      .references(() => operationalAlerts.alertId, {onDelete: 'cascade'}),
    userId: text('user_id')
      .notNull()
      .references(() => users.userId, {onDelete: 'cascade'}),
    readAt: text('read_at').notNull(),
  },
  (table) => [
    primaryKey({columns: [table.alertId, table.userId]}),
    index('alert_reads_user_idx').on(table.userId),
  ],
);

/**
 * Batch 5B — Equipment Metadata & Operational Directory/Knowledge/Certificate Tables
 * (unit-scoped; additive migration 0004; existing equipment columns left untouched).
 */

export const equipmentMetadata = sqliteTable(
  'equipment_metadata',
  {
    eqId: text('eq_id')
      .primaryKey()
      .references(() => equipment.eqId, {onDelete: 'cascade'}),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    serviceVendor: text('service_vendor'),
    technicalSpec: text('technical_spec'),
    coverageStatus: text('coverage_status'),
    formCode: text('form_code'),
    maintenancePolicy: text('maintenance_policy'),
    notes: text('notes'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('equipment_metadata_unit_idx').on(table.unitId)],
);

export const contacts = sqliteTable(
  'contacts',
  {
    contactId: text('contact_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    name: text('name').notNull(),
    roleTitle: text('role_title').notNull(),
    departmentOrVendor: text('department_or_vendor').notNull(),
    kind: text('kind').notNull(), // 'department' | 'vendor' | 'service_provider'
    phone: text('phone').notNull().default(''),
    email: text('email'),
    linkedEquipmentIdsJson: text('linked_equipment_ids_json'),
    serviceAgreementStartIso: text('service_agreement_start_iso'),
    serviceAgreementEndIso: text('service_agreement_end_iso'),
    notes: text('notes'),
    isArchived: integer('is_archived', {mode: 'boolean'}).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('contacts_unit_archived_idx').on(table.unitId, table.isArchived)],
);

export const knowledgeEntries = sqliteTable(
  'knowledge_entries',
  {
    docId: text('doc_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    code: text('code').notNull(),
    kind: text('kind').notNull(), // 'fault' | 'guide'
    title: text('title').notNull(),
    errorCode: text('error_code'),
    equipmentFamily: text('equipment_family'),
    relatedModel: text('related_model'),
    linkedEquipmentIdsJson: text('linked_equipment_ids_json'),
    summary: text('summary').notNull(),
    symptomsJson: text('symptoms_json'),
    possibleCausesJson: text('possible_causes_json'),
    diagnosticStepsJson: text('diagnostic_steps_json'),
    resolutionInstructionsJson: text('resolution_instructions_json'),
    parts: text('parts'),
    documentReferencesJson: text('document_references_json'),
    isArchived: integer('is_archived', {mode: 'boolean'}).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('knowledge_entries_unit_code_unique').on(table.unitId, table.code),
    index('knowledge_entries_unit_archived_idx').on(table.unitId, table.isArchived),
  ],
);

export const vendorCertificates = sqliteTable(
  'vendor_certificates',
  {
    certId: text('cert_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    vendorName: text('vendor_name').notNull(),
    contactId: text('contact_id').references(() => contacts.contactId, {onDelete: 'set null'}),
    linkedEquipmentIdsJson: text('linked_equipment_ids_json'),
    certificateType: text('certificate_type').notNull(),
    certificateNumber: text('certificate_number').notNull(),
    issuedIso: text('issued_iso').notNull(),
    expiresIso: text('expires_iso').notNull(),
    verificationStatus: text('verification_status').notNull().default('pending_verification'),
    verifiedByUserId: text('verified_by_user_id').references(() => users.userId, {
      onDelete: 'set null',
    }),
    verifiedRole: text('verified_role'),
    verifiedAt: text('verified_at'),
    notes: text('notes'),
    isArchived: integer('is_archived', {mode: 'boolean'}).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('vendor_certificates_unit_archived_idx').on(table.unitId, table.isArchived)],
);

export const unitCertificateSettings = sqliteTable('unit_certificate_settings', {
  unitId: text('unit_id')
    .primaryKey()
    .references(() => units.unitId, {onDelete: 'cascade'}),
  alertWindowDays: integer('alert_window_days').notNull().default(45),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Batch 5C — Technical Documents (unit-scoped; additive migration 0005).
 * Metadata + external references only; binary files stay in future R2 storage
 * (storage_provider/storage_object_key are forward-looking placeholders).
 */

export const technicalDocuments = sqliteTable(
  'technical_documents',
  {
    docId: text('doc_id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.unitId, {onDelete: 'restrict'}),
    title: text('title').notNull(),
    category: text('category').notNull(), // DocumentCategory enum (shared/schemas/documents.ts)
    referenceCode: text('reference_code'),
    version: text('version').notNull(),
    documentDateIso: text('document_date_iso').notNull(),
    description: text('description'),
    linkedEquipmentIdsJson: text('linked_equipment_ids_json'),
    linkedContactId: text('contact_id').references(() => contacts.contactId, {
      onDelete: 'set null',
    }),
    supplierName: text('supplier_name'),
    externalUrl: text('external_url'),
    storageProvider: text('storage_provider').notNull().default('none'), // 'none' | 'r2_pending' | 'r2'
    storageObjectKey: text('storage_object_key'),
    fileName: text('file_name'),
    mimeType: text('mime_type'),
    fileSizeBytes: integer('file_size_bytes'),
    isArchived: integer('is_archived', {mode: 'boolean'}).notNull().default(false),
    archivedAt: text('archived_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('technical_documents_unit_archived_idx').on(table.unitId, table.isArchived)],
);
