import {z} from 'zod';
import type {UserRole} from '../types/domain';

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
