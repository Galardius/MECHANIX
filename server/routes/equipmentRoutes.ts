import {Hono} from 'hono';
import {
  archiveToggleBodySchema,
  entityIdParamSchema,
  equipmentListQuerySchema,
  equipmentWriteBodySchema,
  includeArchivedQuerySchema,
  locationListQuerySchema,
  qrCodeParamSchema,
} from '../../shared/schemas/api';
import {managedCategoryFormSchema, managedLocationFormSchema} from '../../shared/schemas/equipment';
import type {AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {enforceScopedUnitId, getRequiredPrincipal, requirePermission} from '../middleware/auth';
import {importEquipment} from '../services/equipmentImport';
import {createRouteServices, readJsonBody} from './routeContext';

export const equipmentRoutes = new Hono<AppEnv>();

equipmentRoutes.get('/equipment', requirePermission('view_portal'), async (c) => {
  const parsed = equipmentListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון או העימוד אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const result = await services.equipment.list(principal, {...parsed.data, unitId});

  return jsonSuccess(c, result.items, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

// Registered BEFORE /equipment/:id so "by-qr" is never captured as an equipment ID
equipmentRoutes.get('/equipment/by-qr/:code', requirePermission('view_portal'), async (c) => {
  const paramParsed = qrCodeParamSchema.safeParse({code: c.req.param('code')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'קוד החיפוש אינו תקין.', paramParsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const requestedUnitId = c.req.query('unitId')?.trim() || undefined;
  const unitId = await enforceScopedUnitId(c, requestedUnitId);
  const services = createRouteServices(c.env.DB);
  const matches = await services.equipment.findByQrCode(principal, paramParsed.data.code, unitId);

  return jsonSuccess(c, matches);
});

// Consolidated equipment detail payload (replaces 7 separate client fetches on EquipmentDetailPage)
equipmentRoutes.get('/equipment/:id/summary', requirePermission('view_portal'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const requestedUnitId = c.req.query('unitId')?.trim() || undefined;
  const unitId = await enforceScopedUnitId(c, requestedUnitId);
  const services = createRouteServices(c.env.DB);

  const equipmentItem = await services.equipment.getById(principal, paramParsed.data.id, unitId);
  const [schedules, signedInspections, correctiveActions, rtsLog, knowledgeEntries, contacts] =
    await Promise.all([
      services.maintenance.list(principal, {unitId, includeArchived: false}),
      services.inspections.listSignedInspections(principal, unitId),
      services.correctiveActions.list(principal, unitId),
      services.correctiveActions.listReturnToService(principal, unitId),
      services.knowledge.list(principal, {unitId, includeArchived: false}),
      services.contacts.list(principal, {unitId, includeArchived: false}),
    ]);

  return jsonSuccess(c, {
    equipment: equipmentItem,
    schedules: schedules.filter((s) => s.eqId === equipmentItem.eqId),
    signedInspections: signedInspections.filter((i) => i.eqId === equipmentItem.eqId),
    correctiveActions: correctiveActions.filter((a) => a.eqId === equipmentItem.eqId),
    returnToServiceLog: rtsLog.filter((r) => r.eqId === equipmentItem.eqId),
    knowledgeEntries: knowledgeEntries.filter(
      (k) =>
        k.linkedEquipmentIds?.includes(equipmentItem.eqId) ||
        (k.equipmentFamily && k.equipmentFamily === equipmentItem.family),
    ),
    contacts: contacts.filter(
      (ct) =>
        ct.linkedEquipmentIds?.includes(equipmentItem.eqId) ||
        ct.departmentOrVendor === equipmentItem.location.department,
    ),
  });
});

equipmentRoutes.get('/equipment/:id', requirePermission('view_portal'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const requestedUnitId = c.req.query('unitId')?.trim() || undefined;
  const unitId = await enforceScopedUnitId(c, requestedUnitId);
  const services = createRouteServices(c.env.DB);
  const item = await services.equipment.getById(principal, paramParsed.data.id, unitId);

  return jsonSuccess(c, item);
});

equipmentRoutes.post('/equipment/import', requirePermission('manage_users_and_base_data'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const services = createRouteServices(c.env.DB);
  const result = await importEquipment(services.db, principal, c.get('requestId'), await readJsonBody(c));
  return jsonSuccess(c, result, 201);
});

equipmentRoutes.post('/equipment', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = equipmentWriteBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הציוד אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.equipment.create(principal, c.get('requestId'), parsed.data, unitId);

  return jsonSuccess(c, created, 201);
});

equipmentRoutes.patch('/equipment/:id', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.equipment.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );

  return jsonSuccess(c, updated);
});

equipmentRoutes.post('/equipment/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const updated = await services.equipment.archive(principal, c.get('requestId'), paramParsed.data.id, unitId);
  return jsonSuccess(c, updated);
});

equipmentRoutes.post('/equipment/:id/restore', requirePermission('manage_users_and_base_data'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const updated = await services.equipment.restore(principal, c.get('requestId'), paramParsed.data.id, unitId);
  return jsonSuccess(c, updated);
});

equipmentRoutes.get('/locations', requirePermission('view_portal'), async (c) => {
  const parsed = locationListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי סינון המיקומים אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const result = await services.locations.list(principal, {...parsed.data, unitId});

  return jsonSuccess(c, result.items, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

equipmentRoutes.post('/locations', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = managedLocationFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני המיקום אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.locations.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

equipmentRoutes.patch('/locations/:id', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.locations.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

equipmentRoutes.post('/locations/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.locations.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

equipmentRoutes.get('/categories', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.categories.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? true,
  });
  return jsonSuccess(c, items);
});

equipmentRoutes.post('/categories', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = managedCategoryFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הקטגוריה אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.categories.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

equipmentRoutes.patch('/categories/:id', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.categories.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

equipmentRoutes.post('/categories/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.categories.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});
