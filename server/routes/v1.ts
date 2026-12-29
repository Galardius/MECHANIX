import {Hono} from 'hono';
import {
  archiveToggleBodySchema,
  closeCorrectiveActionBodySchema,
  createCorrectiveActionBodySchema,
  entityIdParamSchema,
  equipmentListQuerySchema,
  equipmentWriteBodySchema,
  includeArchivedQuerySchema,
  locationListQuerySchema,
  qrCodeParamSchema,
  returnToServiceBodySchema,
  submitSignedInspectionBodySchema,
  taskListQuerySchema,
  updateCorrectiveActionBodySchema,
  type HealthResponse,
} from '../../shared/schemas/api';
import {
  certificateAlertWindowBodySchema,
  contactFormSchema,
  inspectionTemplateFormSchema,
  knowledgeEntryFormSchema,
  vendorCertificateBodySchema,
} from '../../shared/schemas/batch2';
import {managedCategoryFormSchema, managedLocationFormSchema} from '../../shared/schemas/equipment';
import {maintenanceScheduleFormSchema} from '../../shared/schemas/maintenance';
import {ClerkIdentityProvider} from '../auth/clerkIdentityProvider';
import {AuthConfigError, resolveServerAuthConfig} from '../auth/config';
import {csrfProtection, isAllowedOrigin} from '../auth/csrf';
import {D1SessionResolver, extractCookieValue} from '../auth/session';
import {and, asc, eq} from 'drizzle-orm';
import {createDatabase} from '../db/client';
import {users} from '../db/schema';
import {DEFAULT_SESSION_COOKIE_NAME, type AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {
  enforceScopedUnitId,
  getRequiredPrincipal,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import {extractClerkSessionToken} from '../middleware/clerkAuth';
import {D1AlertRepository} from '../repositories/alertRepository';
import {D1AuditRepository} from '../repositories/auditRepository';
import {D1CategoryRepository} from '../repositories/categoryRepository';
import {D1ContactRepository} from '../repositories/contactRepository';
import {D1CorrectiveActionRepository} from '../repositories/correctiveActionRepository';
import {D1EquipmentRepository} from '../repositories/equipmentRepository';
import {D1InspectionRepository} from '../repositories/inspectionRepository';
import {D1KnowledgeRepository} from '../repositories/knowledgeRepository';
import {D1LocationRepository} from '../repositories/locationRepository';
import {D1MaintenanceRepository} from '../repositories/maintenanceRepository';
import {D1SessionRepository} from '../repositories/sessionRepository';
import {D1VendorCertificateRepository} from '../repositories/vendorCertificateRepository';
import {AlertService, TaskService} from '../services/alertService';
import {AuditService} from '../services/auditService';
import {AuthService} from '../services/authService';
import {CategoryService} from '../services/categoryService';
import {ContactService} from '../services/contactService';
import {CorrectiveActionService} from '../services/correctiveActionService';
import {importEquipment} from '../services/equipmentImport';
import {EquipmentService} from '../services/equipmentService';
import {InspectionService} from '../services/inspectionService';
import {KnowledgeService} from '../services/knowledgeService';
import {LocationService} from '../services/locationService';
import {MaintenanceService} from '../services/maintenanceService';
import {VendorCertificateService} from '../services/vendorCertificateService';

export const v1Routes = new Hono<AppEnv>();

async function readJsonBody(c: {req: {json: () => Promise<unknown>}}): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ApiError(400, 'BAD_REQUEST', 'גוף הבקשה אינו בפורמט JSON תקין.');
  }
}

// Public health check endpoint
v1Routes.get('/health', (c) => {
  const payload: HealthResponse = {
    status: 'ok',
    service: 'mechanix-api',
    database: c.env?.DB ? 'configured' : 'unavailable',
    storage: c.env?.STORAGE ? 'configured' : 'not_configured',
  };
  return jsonSuccess(c, payload);
});

function requireClerkModeConfig(env: AppEnv['Bindings']) {
  let resolved;
  try {
    resolved = resolveServerAuthConfig(env);
  } catch (err) {
    if (err instanceof AuthConfigError) {
      throw new ApiError(503, 'INTERNAL_ERROR', 'תצורת אימות הזהות אינה תקינה או חסרה.');
    }
    throw err;
  }
  if (resolved.mode !== 'clerk') {
    throw new ApiError(404, 'NOT_FOUND', 'נתיב ה־API המבוקש לא נמצא.');
  }
  return resolved;
}

/**
 * Exchanges a verified Clerk session JWT (Bearer or __session cookie) for a MECHANIX
 * HttpOnly session cookie + session-bound CSRF cookie.
 * Disabled (404) in default Demo mode; fails closed (503) if Clerk mode is misconfigured.
 */
v1Routes.post('/auth/clerk/exchange', async (c) => {
  const clerkConfig = requireClerkModeConfig(c.env);
  const origin = c.req.header('origin');
  if (!isAllowedOrigin(origin, c.req.url, clerkConfig.authorizedParties.join(','))) {
    throw new ApiError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.');
  }

  const clerkToken = extractClerkSessionToken(c);
  if (!clerkToken) {
    throw new ApiError(401, 'UNAUTHORIZED', 'חסר אסימון אימות.');
  }

  const db = createDatabase(c.env.DB);
  const authService = new AuthService(
    new D1SessionRepository(db),
    new D1SessionResolver(db),
    new AuditService(new D1AuditRepository(db)),
    {
      appEnv: clerkConfig.appEnv,
      sessionCookieName: c.env.SESSION_COOKIE_NAME,
      csrfCookieName: c.env.CSRF_COOKIE_NAME,
    },
  );
  const provider = new ClerkIdentityProvider({
    providerId: clerkConfig.providerId,
    issuer: clerkConfig.issuer,
    authorizedParties: clerkConfig.authorizedParties,
    secretKey: clerkConfig.secretKey,
    jwtKey: clerkConfig.jwtKey,
  });

  const sessionCookieName = c.env.SESSION_COOKIE_NAME || DEFAULT_SESSION_COOKIE_NAME;
  const previousRawSessionToken = extractCookieValue(c.req.header('cookie'), sessionCookieName);
  const issued = await authService.authenticateWithProvider({
    requestId: c.get('requestId'),
    provider,
    credentials: {assertion: clerkToken},
    previousRawSessionToken,
  });

  c.header('Set-Cookie', issued.cookies.sessionCookie, {append: true});
  c.header('Set-Cookie', issued.cookies.csrfCookie, {append: true});
  return jsonSuccess(c, issued.principal);
});

/**
 * Revokes the local MECHANIX session (blocking unchanged-Clerk-session replay) and clears cookies.
 * Disabled (404) in default Demo mode.
 */
v1Routes.post('/auth/clerk/logout', async (c) => {
  const clerkConfig = requireClerkModeConfig(c.env);
  const origin = c.req.header('origin');
  if (!isAllowedOrigin(origin, c.req.url, clerkConfig.authorizedParties.join(','))) {
    throw new ApiError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.');
  }

  const db = createDatabase(c.env.DB);
  const authService = new AuthService(
    new D1SessionRepository(db),
    new D1SessionResolver(db),
    new AuditService(new D1AuditRepository(db)),
    {
      appEnv: clerkConfig.appEnv,
      sessionCookieName: c.env.SESSION_COOKIE_NAME,
      csrfCookieName: c.env.CSRF_COOKIE_NAME,
    },
  );
  const sessionCookieName = c.env.SESSION_COOKIE_NAME || DEFAULT_SESSION_COOKIE_NAME;
  const rawSessionToken = extractCookieValue(c.req.header('cookie'), sessionCookieName);
  const result = await authService.logout({
    requestId: c.get('requestId'),
    rawSessionToken,
  });

  for (const cookie of result.clearCookies) {
    c.header('Set-Cookie', cookie, {append: true});
  }
  return jsonSuccess(c, {revoked: result.revoked});
});

// Deny-by-default authentication guard for every route below, followed by session-bound CSRF validation
v1Routes.use('/*', requireAuth());
v1Routes.use('/*', csrfProtection());

v1Routes.get('/me', requirePermission('view_portal'), (c) => {
  const principal = getRequiredPrincipal(c);
  return jsonSuccess(c, principal);
});

v1Routes.get('/team', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const db = createDatabase(c.env.DB);
  const rows = await db
    .select({
      userId: users.userId,
      fullName: users.fullName,
      role: users.roleId,
    })
    .from(users)
    .where(and(eq(users.unitId, principal.unitId), eq(users.isActive, true)))
    .orderBy(asc(users.fullName));
  return jsonSuccess(c, rows);
});

// ---------------------------------------------------------------------------
// Equipment, Locations & Categories
// ---------------------------------------------------------------------------

v1Routes.get('/equipment', requirePermission('view_portal'), async (c) => {
  const parsed = equipmentListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון או העימוד אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const result = await service.list(principal, {...parsed.data, unitId});

  return jsonSuccess(c, result.items, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

// Registered BEFORE /equipment/:id so "by-qr" is never captured as an equipment ID
v1Routes.get('/equipment/by-qr/:code', requirePermission('view_portal'), async (c) => {
  const paramParsed = qrCodeParamSchema.safeParse({code: c.req.param('code')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'קוד החיפוש אינו תקין.', paramParsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const requestedUnitId = c.req.query('unitId')?.trim() || undefined;
  const unitId = await enforceScopedUnitId(c, requestedUnitId);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const matches = await service.findByQrCode(principal, paramParsed.data.code, unitId);

  return jsonSuccess(c, matches);
});

v1Routes.get('/equipment/:id', requirePermission('view_portal'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const requestedUnitId = c.req.query('unitId')?.trim() || undefined;
  const unitId = await enforceScopedUnitId(c, requestedUnitId);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const item = await service.getById(principal, paramParsed.data.id, unitId);

  return jsonSuccess(c, item);
});

v1Routes.post('/equipment/import', requirePermission('manage_users_and_base_data'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const result = await importEquipment(createDatabase(c.env.DB), principal, c.get('requestId'), await readJsonBody(c));
  return jsonSuccess(c, result, 201);
});

v1Routes.post('/equipment', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = equipmentWriteBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הציוד אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);

  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/equipment/:id', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = equipmentWriteBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הציוד אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );

  return jsonSuccess(c, updated);
});

v1Routes.post('/equipment/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const updated = await service.archive(principal, c.get('requestId'), paramParsed.data.id, unitId);
  return jsonSuccess(c, updated);
});

v1Routes.post('/equipment/:id/restore', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const updated = await service.restore(principal, c.get('requestId'), paramParsed.data.id, unitId);
  return jsonSuccess(c, updated);
});

v1Routes.get('/locations', requirePermission('view_portal'), async (c) => {
  const parsed = locationListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי סינון המיקומים אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new LocationService(new D1LocationRepository(createDatabase(c.env.DB)));
  const result = await service.list(principal, {...parsed.data, unitId});

  return jsonSuccess(c, result.items, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

v1Routes.post('/locations', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = managedLocationFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני המיקום אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new LocationService(new D1LocationRepository(createDatabase(c.env.DB)));
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/locations/:id', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה המיקום אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = managedLocationFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני המיקום אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new LocationService(new D1LocationRepository(createDatabase(c.env.DB)));
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post('/locations/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה המיקום אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await c.req.json().catch(() => ({}));
  const bodyParsed = archiveToggleBodySchema.safeParse(raw);
  if (!bodyParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new LocationService(new D1LocationRepository(createDatabase(c.env.DB)));
  const updated = await service.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.get('/categories', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new CategoryService(new D1CategoryRepository(createDatabase(c.env.DB)));
  const items = await service.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? true,
  });
  return jsonSuccess(c, items);
});

v1Routes.post('/categories', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = managedCategoryFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הקטגוריה אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new CategoryService(new D1CategoryRepository(createDatabase(c.env.DB)));
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/categories/:id', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הקטגוריה אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = managedCategoryFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הקטגוריה אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new CategoryService(new D1CategoryRepository(createDatabase(c.env.DB)));
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post('/categories/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הקטגוריה אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await c.req.json().catch(() => ({}));
  const bodyParsed = archiveToggleBodySchema.safeParse(raw);
  if (!bodyParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new CategoryService(new D1CategoryRepository(createDatabase(c.env.DB)));
  const updated = await service.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

// ---------------------------------------------------------------------------
// Maintenance Schedules
// ---------------------------------------------------------------------------

v1Routes.get('/schedules', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new MaintenanceService(new D1MaintenanceRepository(createDatabase(c.env.DB)));
  const items = await service.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
  });
  return jsonSuccess(c, items);
});

v1Routes.post('/schedules', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = maintenanceScheduleFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני תזמון התחזוקה אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new MaintenanceService(new D1MaintenanceRepository(createDatabase(c.env.DB)));
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/schedules/:id', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה התזמון אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = maintenanceScheduleFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני תזמון התחזוקה אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new MaintenanceService(new D1MaintenanceRepository(createDatabase(c.env.DB)));
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post('/schedules/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה התזמון אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await c.req.json().catch(() => ({}));
  const bodyParsed = archiveToggleBodySchema.safeParse(raw);
  if (!bodyParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new MaintenanceService(new D1MaintenanceRepository(createDatabase(c.env.DB)));
  const updated = await service.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

// ---------------------------------------------------------------------------
// Inspection Templates & Signed Inspections
// ---------------------------------------------------------------------------

v1Routes.get('/inspection-templates', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new InspectionService(new D1InspectionRepository(createDatabase(c.env.DB)));
  const items = await service.listTemplates(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
  });
  return jsonSuccess(c, items);
});

v1Routes.post('/inspection-templates', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = inspectionTemplateFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני תבנית הביקורת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new InspectionService(new D1InspectionRepository(createDatabase(c.env.DB)));
  const created = await service.createTemplate(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/inspection-templates/:id', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה התבנית אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = inspectionTemplateFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני תבנית הביקורת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new InspectionService(new D1InspectionRepository(createDatabase(c.env.DB)));
  const updated = await service.updateTemplate(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post(
  '/inspection-templates/:id/archive',
  requirePermission('manage_users_and_base_data'),
  async (c) => {
    const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
    if (!paramParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה התבנית אינו תקין.', paramParsed.error.flatten());
    }
    const raw = await c.req.json().catch(() => ({}));
    const bodyParsed = archiveToggleBodySchema.safeParse(raw);
    if (!bodyParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const service = new InspectionService(new D1InspectionRepository(createDatabase(c.env.DB)));
    const updated = await service.setTemplateArchived(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      bodyParsed.data.isArchived,
      unitId,
    );
    return jsonSuccess(c, updated);
  },
);

v1Routes.get('/inspections', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new InspectionService(new D1InspectionRepository(createDatabase(c.env.DB)));
  const items = await service.listSignedInspections(principal, unitId);
  return jsonSuccess(c, items);
});

v1Routes.post('/inspections', requirePermission('execute_inspection'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = submitSignedInspectionBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הביקורת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new InspectionService(new D1InspectionRepository(createDatabase(c.env.DB)));
  const created = await service.submitSignedInspection(
    principal,
    c.get('requestId'),
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, created, 201);
});

// ---------------------------------------------------------------------------
// Corrective Actions & Return to Service
// ---------------------------------------------------------------------------

v1Routes.get('/corrective-actions', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const db = createDatabase(c.env.DB);
  const service = new CorrectiveActionService(
    new D1CorrectiveActionRepository(db),
    new AuditService(new D1AuditRepository(db)),
  );
  const items = await service.list(principal, unitId);
  return jsonSuccess(c, items);
});

v1Routes.post('/corrective-actions', requirePermission('report_corrective_action'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = createCorrectiveActionBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הפעולה המתקנת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const db = createDatabase(c.env.DB);
  const service = new CorrectiveActionService(
    new D1CorrectiveActionRepository(db),
    new AuditService(new D1AuditRepository(db)),
  );
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/corrective-actions/:id', requirePermission('report_corrective_action'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הפעולה המתקנת אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = updateCorrectiveActionBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני עדכון הפעולה המתקנת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const db = createDatabase(c.env.DB);
  const service = new CorrectiveActionService(
    new D1CorrectiveActionRepository(db),
    new AuditService(new D1AuditRepository(db)),
  );
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post(
  '/corrective-actions/:id/close',
  requirePermission('approve_corrective_closure'),
  async (c) => {
    const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
    if (!paramParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הפעולה המתקנת אינו תקין.', paramParsed.error.flatten());
    }
    const raw = await readJsonBody(c);
    const parsed = closeCorrectiveActionBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'נדרש נימוק סגירה תקין.', parsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const db = createDatabase(c.env.DB);
    const service = new CorrectiveActionService(
      new D1CorrectiveActionRepository(db),
      new AuditService(new D1AuditRepository(db)),
    );
    const closed = await service.close(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      parsed.data.closureNote,
      unitId,
    );
    return jsonSuccess(c, closed);
  },
);

v1Routes.get('/return-to-service', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const db = createDatabase(c.env.DB);
  const service = new CorrectiveActionService(
    new D1CorrectiveActionRepository(db),
    new AuditService(new D1AuditRepository(db)),
  );
  const items = await service.listReturnToService(principal, unitId);
  return jsonSuccess(c, items);
});

// Status-specific RBAC (return_from_maintenance vs return_from_down) enforced inside CorrectiveActionService
v1Routes.post('/return-to-service', async (c) => {
  const raw = await readJsonBody(c);
  const parsed = returnToServiceBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני ההחזרה לשירות אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const db = createDatabase(c.env.DB);
  const service = new CorrectiveActionService(
    new D1CorrectiveActionRepository(db),
    new AuditService(new D1AuditRepository(db)),
  );
  const record = await service.authorizeReturnToService(
    principal,
    c.get('requestId'),
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, record, 201);
});

// ---------------------------------------------------------------------------
// Operational Alerts & Derived Tasks
// ---------------------------------------------------------------------------

v1Routes.get('/alerts', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new AlertService(new D1AlertRepository(createDatabase(c.env.DB)));
  const items = await service.list(principal, unitId);
  return jsonSuccess(c, items);
});

// Registered BEFORE /alerts/:id/read so "read-all" is never captured as an alert ID
v1Routes.post('/alerts/read-all', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new AlertService(new D1AlertRepository(createDatabase(c.env.DB)));
  await service.markAllRead(principal, unitId);
  return jsonSuccess(c, {markedAllRead: true});
});

v1Routes.post('/alerts/:id/read', requirePermission('view_portal'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה ההתראה אינו תקין.', paramParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new AlertService(new D1AlertRepository(createDatabase(c.env.DB)));
  const items = await service.markRead(principal, paramParsed.data.id, unitId);
  return jsonSuccess(c, items);
});

v1Routes.get('/tasks', requirePermission('view_portal'), async (c) => {
  const parsed = taskListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר טווח המשימות אינו תקין.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const db = createDatabase(c.env.DB);
  const service = new TaskService(
    new D1MaintenanceRepository(db),
    new D1CorrectiveActionRepository(db),
  );
  const items = await service.listByRange(principal, parsed.data.range, unitId);
  return jsonSuccess(c, items);
});

// ---------------------------------------------------------------------------
// Batch 5B — Contacts, Knowledge Entries & Vendor Certificates
// ---------------------------------------------------------------------------

v1Routes.get('/contacts', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new ContactService(new D1ContactRepository(createDatabase(c.env.DB)));
  const items = await service.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
    q: parsed.data.q,
  });
  return jsonSuccess(c, items);
});

v1Routes.post('/contacts', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = contactFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני איש הקשר אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new ContactService(new D1ContactRepository(createDatabase(c.env.DB)));
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/contacts/:id', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה איש הקשר אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = contactFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני איש הקשר אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new ContactService(new D1ContactRepository(createDatabase(c.env.DB)));
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post('/contacts/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה איש הקשר אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await c.req.json().catch(() => ({}));
  const bodyParsed = archiveToggleBodySchema.safeParse(raw);
  if (!bodyParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new ContactService(new D1ContactRepository(createDatabase(c.env.DB)));
  const updated = await service.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.get('/knowledge', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new KnowledgeService(new D1KnowledgeRepository(createDatabase(c.env.DB)));
  const items = await service.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
    q: parsed.data.q,
  });
  return jsonSuccess(c, items);
});

v1Routes.post('/knowledge', requirePermission('report_corrective_action'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = knowledgeEntryFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני רשומת הידע אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new KnowledgeService(new D1KnowledgeRepository(createDatabase(c.env.DB)));
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch('/knowledge/:id', requirePermission('report_corrective_action'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה רשומת הידע אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = knowledgeEntryFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני רשומת הידע אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new KnowledgeService(new D1KnowledgeRepository(createDatabase(c.env.DB)));
  const updated = await service.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.post('/knowledge/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה רשומת הידע אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await c.req.json().catch(() => ({}));
  const bodyParsed = archiveToggleBodySchema.safeParse(raw);
  if (!bodyParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new KnowledgeService(new D1KnowledgeRepository(createDatabase(c.env.DB)));
  const updated = await service.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

v1Routes.get('/vendor-certificates', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new VendorCertificateService(
    new D1VendorCertificateRepository(createDatabase(c.env.DB)),
  );
  const result = await service.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
  });
  return jsonSuccess(c, result);
});

// Registered BEFORE /vendor-certificates/:id so "alert-window" is never treated as a certId
v1Routes.put(
  '/vendor-certificates/alert-window',
  requirePermission('manage_users_and_base_data'),
  async (c) => {
    const raw = await readJsonBody(c);
    const parsed = certificateAlertWindowBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'חלון ההתראה אינו תקין.', parsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const service = new VendorCertificateService(
      new D1VendorCertificateRepository(createDatabase(c.env.DB)),
    );
    const alertWindowDays = await service.setAlertWindowDays(
      principal,
      c.get('requestId'),
      parsed.data.alertWindowDays,
      unitId,
    );
    return jsonSuccess(c, {alertWindowDays});
  },
);

v1Routes.post('/vendor-certificates', requirePermission('report_corrective_action'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = vendorCertificateBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני אישור הספק אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const service = new VendorCertificateService(
    new D1VendorCertificateRepository(createDatabase(c.env.DB)),
  );
  const created = await service.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

v1Routes.patch(
  '/vendor-certificates/:id',
  requirePermission('report_corrective_action'),
  async (c) => {
    const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
    if (!paramParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה האישור אינו תקין.', paramParsed.error.flatten());
    }
    const raw = await readJsonBody(c);
    const parsed = vendorCertificateBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני אישור הספק אינם תקינים.', parsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const service = new VendorCertificateService(
      new D1VendorCertificateRepository(createDatabase(c.env.DB)),
    );
    const updated = await service.update(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      parsed.data,
      unitId,
    );
    return jsonSuccess(c, updated);
  },
);

v1Routes.post(
  '/vendor-certificates/:id/archive',
  requirePermission('manage_users_and_base_data'),
  async (c) => {
    const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
    if (!paramParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה האישור אינו תקין.', paramParsed.error.flatten());
    }
    const raw = await c.req.json().catch(() => ({}));
    const bodyParsed = archiveToggleBodySchema.safeParse(raw);
    if (!bodyParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const service = new VendorCertificateService(
      new D1VendorCertificateRepository(createDatabase(c.env.DB)),
    );
    const updated = await service.setArchived(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      bodyParsed.data.isArchived,
      unitId,
    );
    return jsonSuccess(c, updated);
  },
);

v1Routes.post(
  '/vendor-certificates/:id/verify',
  requirePermission('verify_vendor_certificate'),
  async (c) => {
    const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
    if (!paramParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה האישור אינו תקין.', paramParsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const service = new VendorCertificateService(
      new D1VendorCertificateRepository(createDatabase(c.env.DB)),
    );
    const verified = await service.verify(principal, c.get('requestId'), paramParsed.data.id, unitId);
    return jsonSuccess(c, verified);
  },
);
