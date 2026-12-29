import {Hono} from 'hono';
import {
  archiveToggleBodySchema,
  entityIdParamSchema,
  includeArchivedQuerySchema,
} from '../../shared/schemas/api';
import {maintenanceScheduleFormSchema} from '../../shared/schemas/maintenance';
import type {AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {enforceScopedUnitId, getRequiredPrincipal, requirePermission} from '../middleware/auth';
import {createRouteServices, readJsonBody} from './routeContext';

export const maintenanceRoutes = new Hono<AppEnv>();

maintenanceRoutes.get('/schedules', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.maintenance.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
  });
  return jsonSuccess(c, items);
});

maintenanceRoutes.post('/schedules', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = maintenanceScheduleFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני תזמון התחזוקה אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.maintenance.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

maintenanceRoutes.patch('/schedules/:id', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.maintenance.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

maintenanceRoutes.post('/schedules/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.maintenance.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});
