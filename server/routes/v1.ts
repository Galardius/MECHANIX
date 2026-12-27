import {Hono} from 'hono';
import {
  entityIdParamSchema,
  equipmentListQuerySchema,
  locationListQuerySchema,
  type HealthResponse,
} from '../../shared/schemas/api';
import {csrfProtection} from '../auth/csrf';
import {createDatabase} from '../db/client';
import type {AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {
  enforceScopedUnitId,
  getRequiredPrincipal,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import {D1EquipmentRepository} from '../repositories/equipmentRepository';
import {D1LocationRepository} from '../repositories/locationRepository';
import {EquipmentService} from '../services/equipmentService';
import {LocationService} from '../services/locationService';

export const v1Routes = new Hono<AppEnv>();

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

// Deny-by-default authentication guard for every route below, followed by session-bound CSRF validation
v1Routes.use('/*', requireAuth());
v1Routes.use('/*', csrfProtection());

v1Routes.get('/me', requirePermission('view_portal'), (c) => {
  const principal = getRequiredPrincipal(c);
  return jsonSuccess(c, principal);
});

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
