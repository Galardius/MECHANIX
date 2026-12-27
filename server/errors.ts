import type {Context} from 'hono';
import type {ContentfulStatusCode} from 'hono/utils/http-status';
import {getNow} from '../shared/domain/clock';
import type {ApiErrorEnvelope, ApiErrorPayload, ApiMeta, ApiSuccessEnvelope} from '../shared/schemas/api';
import type {AppEnv} from './env';

export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: ApiErrorPayload['code'];
  readonly details?: unknown;

  constructor(
    status: ContentfulStatusCode,
    code: ApiErrorPayload['code'],
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function buildMeta(
  c: Context<AppEnv>,
  pagination?: ApiMeta['pagination'],
): ApiMeta {
  return {
    requestId: c.get('requestId') || 'unknown',
    timestampIso: getNow().toISOString(),
    ...(pagination ? {pagination} : {}),
  };
}

export function jsonSuccess<T>(
  c: Context<AppEnv>,
  data: T,
  status: ContentfulStatusCode = 200,
  pagination?: ApiMeta['pagination'],
) {
  const body: ApiSuccessEnvelope<T> = {
    ok: true,
    data,
    meta: buildMeta(c, pagination),
  };
  return c.json(body, status);
}

export function jsonError(
  c: Context<AppEnv>,
  status: ContentfulStatusCode,
  code: ApiErrorPayload['code'],
  message: string,
  details?: unknown,
) {
  const body: ApiErrorEnvelope = {
    ok: false,
    error: {
      code,
      message,
      ...(details !== undefined ? {details} : {}),
    },
    meta: buildMeta(c),
  };
  return c.json(body, status);
}

export function handleUnexpectedError(c: Context<AppEnv>, err: unknown) {
  if (err instanceof ApiError) {
    return jsonError(c, err.status, err.code, err.message, err.details);
  }
  console.error('[mechanix-api] Unhandled error', {
    requestId: c.get('requestId'),
    error: err instanceof Error ? err.message : String(err),
  });
  return jsonError(c, 500, 'INTERNAL_ERROR', 'אירעה שגיאת שרת פנימית.');
}
