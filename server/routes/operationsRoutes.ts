import {Hono} from 'hono';
import {and, eq, ne, sql} from 'drizzle-orm';
import {diffDaysIso, getTodayIso} from '../../shared/domain/clock';
import {evaluateVendorCertificate} from '../../shared/domain/vendorCertificates';
import {
  archiveToggleBodySchema,
  closeCorrectiveActionBodySchema,
  createCorrectiveActionBodySchema,
  entityIdParamSchema,
  includeArchivedQuerySchema,
  returnToServiceBodySchema,
  taskListQuerySchema,
  updateCorrectiveActionBodySchema,
} from '../../shared/schemas/api';
import {technicalDocumentFormSchema} from '../../shared/schemas/documents';
import {
  certificateAlertWindowBodySchema,
  contactFormSchema,
  knowledgeEntryFormSchema,
  vendorCertificateBodySchema,
} from '../../shared/schemas/operations';
import type {DashboardSummary, UpcomingInspectionPreview} from '../../shared/types/domain';
import {equipment} from '../db/schema';
import type {AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {enforceScopedUnitId, getRequiredPrincipal, requirePermission} from '../middleware/auth';
import {createRouteServices, readJsonBody} from './routeContext';

export const operationsRoutes = new Hono<AppEnv>();

// ---------------------------------------------------------------------------
// Consolidated Dashboard Summary (replaces 8 parallel client fetches)
// ---------------------------------------------------------------------------

operationsRoutes.get('/dashboard/summary', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const todayIso = getTodayIso();

  const [eqCounts, schedules, actions, signedInspections, operationalAlerts, certData] =
    await Promise.all([
      services.db
        .select({
          activeEquipmentCount: sql<number>`count(*)`,
          activeUnitsTotal: sql<number>`coalesce(sum(${equipment.quantity}), 0)`,
        })
        .from(equipment)
        .where(and(eq(equipment.unitId, unitId), ne(equipment.status, 'archived'))),
      services.maintenance.list(principal, {unitId, includeArchived: false}),
      services.correctiveActions.list(principal, unitId),
      services.inspections.listSignedInspections(principal, unitId),
      services.alerts.list(principal, unitId),
      services.vendorCertificates.list(principal, {unitId, includeArchived: false}),
    ]);

  const openActionDueDates = actions
    .filter((a) => a.status !== 'closed')
    .map((a) => a.dueIso);
  const allDueDates = [...openActionDueDates, ...schedules.map((s) => s.nextDueIso)];

  let todayTasksCount = 0;
  let weekTasksCount = 0;
  let monthTasksCount = 0;
  for (const dueIso of allDueDates) {
    const diff = diffDaysIso(todayIso, dueIso);
    if (diff <= 0) todayTasksCount += 1;
    if (diff <= 7) weekTasksCount += 1;
    if (diff <= 31) monthTasksCount += 1;
  }

  const upcomingInspections: UpcomingInspectionPreview[] = [...schedules]
    .sort((a, b) => a.nextDueIso.localeCompare(b.nextDueIso))
    .slice(0, 12)
    .map((sched) => ({
      schedId: sched.schedId,
      eqId: sched.eqId,
      eqName: sched.eqName,
      locationLabel: [sched.building, sched.department].filter(Boolean).join(' · '),
      dueIso: sched.nextDueIso,
      frequency: sched.frequency,
      isExternalVendor: sched.isExternalVendor,
      policy: sched.policy,
    }));

  const certAttentionCount = certData.items.filter(
    (cert) => evaluateVendorCertificate(cert, certData.alertWindowDays).requiresAttention,
  ).length;

  const summary: DashboardSummary = {
    todayTasksCount,
    weekTasksCount,
    monthTasksCount,
    activeEquipmentCount: Number(eqCounts[0]?.activeEquipmentCount ?? 0),
    activeUnitsTotal: Number(eqCounts[0]?.activeUnitsTotal ?? 0),
    signedInspectionsCount: signedInspections.length,
    certAttentionCount,
    upcomingInspections,
    operationalAlerts,
  };

  return jsonSuccess(c, summary);
});

// ---------------------------------------------------------------------------
// Corrective Actions & Return to Service
// ---------------------------------------------------------------------------

operationsRoutes.get('/corrective-actions', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const items = await services.correctiveActions.list(principal, unitId);
  return jsonSuccess(c, items);
});

operationsRoutes.post('/corrective-actions', requirePermission('report_corrective_action'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = createCorrectiveActionBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני הפעולה המתקנת אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.correctiveActions.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

operationsRoutes.patch('/corrective-actions/:id', requirePermission('report_corrective_action'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.correctiveActions.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

operationsRoutes.post(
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
    const services = createRouteServices(c.env.DB);
    const closed = await services.correctiveActions.close(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      parsed.data.closureNote,
      unitId,
    );
    return jsonSuccess(c, closed);
  },
);

operationsRoutes.get('/return-to-service', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const items = await services.correctiveActions.listReturnToService(principal, unitId);
  return jsonSuccess(c, items);
});

// Status-specific RBAC (return_from_maintenance vs return_from_down) enforced inside CorrectiveActionService
operationsRoutes.post('/return-to-service', async (c) => {
  const raw = await readJsonBody(c);
  const parsed = returnToServiceBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני ההחזרה לשירות אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const record = await services.correctiveActions.authorizeReturnToService(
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

operationsRoutes.get('/alerts', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const items = await services.alerts.list(principal, unitId);
  return jsonSuccess(c, items);
});

// Registered BEFORE /alerts/:id/read so "read-all" is never captured as an alert ID
operationsRoutes.post('/alerts/read-all', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  await services.alerts.markAllRead(principal, unitId);
  return jsonSuccess(c, {markedAllRead: true});
});

operationsRoutes.post('/alerts/:id/read', requirePermission('view_portal'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה ההתראה אינו תקין.', paramParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const items = await services.alerts.markRead(principal, paramParsed.data.id, unitId);
  return jsonSuccess(c, items);
});

operationsRoutes.get('/tasks', requirePermission('view_portal'), async (c) => {
  const parsed = taskListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר טווח המשימות אינו תקין.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.tasks.listByRange(principal, parsed.data.range, unitId);
  return jsonSuccess(c, items);
});

// ---------------------------------------------------------------------------
// Contacts, Knowledge Entries & Vendor Certificates
// ---------------------------------------------------------------------------

operationsRoutes.get('/contacts', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.contacts.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
    q: parsed.data.q,
  });
  return jsonSuccess(c, items);
});

operationsRoutes.post('/contacts', requirePermission('manage_users_and_base_data'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = contactFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני איש הקשר אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.contacts.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

operationsRoutes.patch('/contacts/:id', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.contacts.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

operationsRoutes.post('/contacts/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.contacts.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

operationsRoutes.get('/knowledge', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.knowledge.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
    q: parsed.data.q,
  });
  return jsonSuccess(c, items);
});

operationsRoutes.post('/knowledge', requirePermission('report_corrective_action'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = knowledgeEntryFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני רשומת הידע אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.knowledge.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

operationsRoutes.patch('/knowledge/:id', requirePermission('report_corrective_action'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.knowledge.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

operationsRoutes.post('/knowledge/:id/archive', requirePermission('manage_users_and_base_data'), async (c) => {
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
  const services = createRouteServices(c.env.DB);
  const updated = await services.knowledge.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

// ---------------------------------------------------------------------------
// Technical Documents (Batch 5C)
// ---------------------------------------------------------------------------

operationsRoutes.get('/documents', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const items = await services.documents.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
    q: parsed.data.q,
  });
  return jsonSuccess(c, items);
});

operationsRoutes.post('/documents', requirePermission('report_corrective_action'), async (c) => {
  const raw = await readJsonBody(c);
  const parsed = technicalDocumentFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני המסמך הטכני אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const created = await services.documents.create(principal, c.get('requestId'), parsed.data, unitId);
  return jsonSuccess(c, created, 201);
});

operationsRoutes.patch('/documents/:id', requirePermission('report_corrective_action'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה המסמך הטכני אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await readJsonBody(c);
  const parsed = technicalDocumentFormSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני המסמך הטכני אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const updated = await services.documents.update(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    parsed.data,
    unitId,
  );
  return jsonSuccess(c, updated);
});

operationsRoutes.post('/documents/:id/archive', requirePermission('approve_corrective_closure'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה המסמך הטכני אינו תקין.', paramParsed.error.flatten());
  }
  const raw = await c.req.json().catch(() => ({}));
  const bodyParsed = archiveToggleBodySchema.safeParse(raw);
  if (!bodyParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטר הארכוב אינו תקין.', bodyParsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
  const services = createRouteServices(c.env.DB);
  const updated = await services.documents.setArchived(
    principal,
    c.get('requestId'),
    paramParsed.data.id,
    bodyParsed.data.isArchived,
    unitId,
  );
  return jsonSuccess(c, updated);
});

operationsRoutes.get('/vendor-certificates', requirePermission('view_portal'), async (c) => {
  const parsed = includeArchivedQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון אינם תקינים.', parsed.error.flatten());
  }
  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const services = createRouteServices(c.env.DB);
  const result = await services.vendorCertificates.list(principal, {
    unitId,
    includeArchived: parsed.data.includeArchived ?? false,
  });
  return jsonSuccess(c, result);
});

// Registered BEFORE /vendor-certificates/:id so "alert-window" is never treated as a certId
operationsRoutes.put(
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
    const services = createRouteServices(c.env.DB);
    const alertWindowDays = await services.vendorCertificates.setAlertWindowDays(
      principal,
      c.get('requestId'),
      parsed.data.alertWindowDays,
      unitId,
    );
    return jsonSuccess(c, {alertWindowDays});
  },
);

operationsRoutes.post(
  '/vendor-certificates',
  requirePermission('report_corrective_action'),
  async (c) => {
    const raw = await readJsonBody(c);
    const parsed = vendorCertificateBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'נתוני אישור הספק אינם תקינים.', parsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const services = createRouteServices(c.env.DB);
    const created = await services.vendorCertificates.create(
      principal,
      c.get('requestId'),
      parsed.data,
      unitId,
    );
    return jsonSuccess(c, created, 201);
  },
);

operationsRoutes.patch(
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
    const services = createRouteServices(c.env.DB);
    const updated = await services.vendorCertificates.update(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      parsed.data,
      unitId,
    );
    return jsonSuccess(c, updated);
  },
);

operationsRoutes.post(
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
    const services = createRouteServices(c.env.DB);
    const updated = await services.vendorCertificates.setArchived(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      bodyParsed.data.isArchived,
      unitId,
    );
    return jsonSuccess(c, updated);
  },
);

operationsRoutes.post(
  '/vendor-certificates/:id/verify',
  requirePermission('verify_vendor_certificate'),
  async (c) => {
    const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
    if (!paramParsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה האישור אינו תקין.', paramParsed.error.flatten());
    }
    const principal = getRequiredPrincipal(c);
    const unitId = await enforceScopedUnitId(c, c.req.query('unitId')?.trim() || undefined);
    const services = createRouteServices(c.env.DB);
    const verified = await services.vendorCertificates.verify(
      principal,
      c.get('requestId'),
      paramParsed.data.id,
      unitId,
    );
    return jsonSuccess(c, verified);
  },
);
