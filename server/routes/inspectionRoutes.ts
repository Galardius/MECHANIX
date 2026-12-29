import {Hono} from 'hono';
import {
  archiveToggleBodySchema,
  entityIdParamSchema,
  includeArchivedQuerySchema,
  submitSignedInspectionBodySchema,
} from '../../shared/schemas/api';
import {inspectionTemplateFormSchema} from '../../shared/schemas/operations';
import type {AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {enforceScopedUnitId, getRequiredPrincipal, requirePermission} from '../middleware/auth';
import {createRouteServices, readJsonBody} from './routeContext';

export const inspectionRoutes = new Hono<AppEnv>();

inspectionRoutes.get('/inspection-templates', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.inspections.listTemplates(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
  });
  return jsonSuccess(c, items);
});

inspectionRoutes.post('/inspection-templates', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = inspectionTemplateFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני תבנית הביקורת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.inspections.createTemplate(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

inspectionRoutes.patch('/inspection-templates/:id', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.inspections.updateTemplate(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

inspectionRoutes.post(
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
    const services = createRouteServices(c.env.DB);
    const updated = await services.inspections.setTemplateArchived(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      bodyParsed.data.isArchived,
      unitId,
    );
    return jsonSuccess(c, updated);
  },
);

inspectionRoutes.get('/inspections', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const items = await services.inspections.listSignedInspections(principal, unitId);
  return jsonSuccess(c, items);
});

inspectionRoutes.post('/inspections', requirePermission('execute_inspection'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = submitSignedInspectionBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הביקורת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.inspections.submitSignedInspection(
    principal,
    c.get('requestId'),
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, created, 201);
});
