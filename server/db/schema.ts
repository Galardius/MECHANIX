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
    index('equipment_unit_idx').on(table.unitId),
    index('equipment_category_idx').on(table.categoryId),
    index('equipment_location_idx').on(table.locationId),
    index('equipment_status_idx').on(table.status),
  ],
);
