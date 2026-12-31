import {z} from 'zod';
import {isValidIsoDate} from '../domain/clock';
import type {UserRole} from '../types/domain';
import {correctiveActionUpdateSchema} from './operations';
import {equipmentFormSchema} from './equipment';

export const API_BASE_PATH = '/api/v1';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const equipmentListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  categoryId: z.string().trim().max(80).optional(),
  locationId: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'maintenance', 'down', 'archived']).optional(),
  unitId: z.string().trim().max(80).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const locationListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  building: z.string().trim().max(120).optional(),
  unitId: z.string().trim().max(80).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const entityIdParamSchema = z.object({
  id: z.string().trim().min(1).max(120),
});

export const qrCodeParamSchema = z.object({
  code: z.string().trim().min(1).max(120),
});

export const includeArchivedQuerySchema = z.object({
  unitId: z.string().trim().max(80).optional(),
  q: z.string().trim().max(120).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const taskListQuerySchema = z.object({
  range: z.enum(['today', 'week', 'month', 'year']).default('today'),
  unitId: z.string().trim().max(80).optional(),
});

export const archiveToggleBodySchema = z.object({
  isArchived: z.boolean().default(true),
});

export const equipmentWriteBodySchema = equipmentFormSchema.and(
  z.object({
    categoryId: z.string().trim().min(1).max(80).optional(),
    locationId: z.string().trim().min(1).max(80).optional(),
  }),
);

const isoDateString = z
  .string()
  .trim()
  .refine((val) => isValidIsoDate(val), 'יש להזין תאריך תקין בפורמט YYYY-MM-DD.');

export const inspectionAnswerSnapshotSchema = z.object({
  index: z.number().int().min(0),
  section: z.string().trim().optional(),
  label: z.string().trim().min(1).max(240),
  isMandatory: z.boolean().optional(),
  isCritical: z.boolean().optional(),
  value: z.enum(['pass', 'fail', 'na', '']),
  note: z.string().trim().max(1000).optional(),
});

export const submitSignedInspectionBodySchema = z.object({
  eqId: z.string().trim().min(1).max(80),
  templateId: z.string().trim().min(1).max(120),
  schedId: z.string().trim().min(1).max(120).optional(),
  inspectionDate: isoDateString,
  technicianName: z.string().trim().min(1).max(120).optional(),
  signatureName: z
    .string()
    .trim()
    .min(2, 'נדרשת חתימה מפורשת (לפחות 2 תווים).')
    .max(120),
  generalNotes: z.string().trim().max(2000).optional(),
  itemsSnapshot: z
    .array(inspectionAnswerSnapshotSchema)
    .min(1, 'יש לכלול לפחות סעיף ביקורת אחד.'),
});

export const createCorrectiveActionBodySchema = z.object({
  eqId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(3, 'יש להזין כותרת לפעולה המתקנת.').max(180),
  description: z.string().trim().min(3, 'יש להזין פירוט לליקוי.').max(1500),
  severity: z.enum(['high', 'medium', 'low']),
  dueIso: isoDateString,
  assigneeName: z.string().trim().max(100).optional(),
  setEquipmentStatus: z.enum(['unchanged', 'maintenance', 'down']).optional(),
});

export const updateCorrectiveActionBodySchema = z.union([
  correctiveActionUpdateSchema.extend({
    status: z.enum(['open', 'in_progress', 'pending_approval']).optional(),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    status: z.enum(['open', 'in_progress', 'pending_approval']),
    note: z.string().trim().max(1000).optional(),
  }),
]);

export const closeCorrectiveActionBodySchema = z.object({
  closureNote: z.string().trim().min(3, 'נדרש נימוק סגירה (לפחות 3 תווים).').max(1500),
});

export const returnToServiceBodySchema = z.object({
  eqId: z.string().trim().min(1).max(80),
  reason: z.string().trim().min(3, 'נדרש נימוק מפורש להחזרה לשירות (לפחות 3 תווים).').max(1500),
});

export interface ApiMeta {
  readonly requestId: string;
  readonly timestampIso: string;
  readonly pagination?: {
    readonly page: number;
    readonly pageSize: number;
    readonly total: number;
    readonly totalPages: number;
  };
}

export interface ApiSuccessEnvelope<T> {
  readonly ok: true;
  readonly data: T;
  readonly meta: ApiMeta;
}

export interface ApiErrorPayload {
  readonly code:
    | 'BAD_REQUEST'
    | 'VALIDATION_ERROR'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'NOT_FOUND'
    | 'CONFLICT'
    | 'CSRF_INVALID'
    | 'INTERNAL_ERROR';
  readonly message: string;
  readonly details?: unknown;
}

export interface ApiErrorEnvelope {
  readonly ok: false;
  readonly error: ApiErrorPayload;
  readonly meta: ApiMeta;
}

export interface AuthenticatedPrincipal {
  readonly userId: string;
  readonly username: string;
  readonly fullName: string;
  readonly role: UserRole;
  readonly unitId: string;
  readonly unitName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly sessionId: string;
  readonly permissions: readonly string[];
}

export interface HealthResponse {
  readonly status: 'ok';
  readonly service: 'mechanix-api';
  readonly database: 'configured' | 'unavailable';
  readonly storage: 'configured' | 'not_configured';
}
