import {API_BASE_PATH, type ApiErrorEnvelope, type ApiSuccessEnvelope} from '@shared/schemas/api';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

export interface ApiClientOptions {
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly getCsrfToken?: () => string | null;
}

/**
 * Typed HTTP client for /api/v1/*.
 * Errors always propagate loudly — never falls back silently to demo fixtures.
 */
export class MechanixApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly getCsrfToken?: () => string | null;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? API_BASE_PATH).replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.getCsrfToken = options.getCsrfToken;
  }

  async get<T>(
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
  ): Promise<ApiSuccessEnvelope<T>> {
    return this.request<T>('GET', path, query);
  }

  async post<T>(
    path: string,
    options?: {
      readonly body?: unknown;
      readonly headers?: Readonly<Record<string, string>>;
      readonly query?: Record<string, string | number | boolean | undefined>;
    },
  ): Promise<ApiSuccessEnvelope<T>> {
    return this.request<T>('POST', path, options?.query, options?.body, options?.headers);
  }

  async put<T>(
    path: string,
    options?: {
      readonly body?: unknown;
      readonly headers?: Readonly<Record<string, string>>;
      readonly query?: Record<string, string | number | boolean | undefined>;
    },
  ): Promise<ApiSuccessEnvelope<T>> {
    return this.request<T>('PUT', path, options?.query, options?.body, options?.headers);
  }

  async patch<T>(
    path: string,
    options?: {
      readonly body?: unknown;
      readonly headers?: Readonly<Record<string, string>>;
      readonly query?: Record<string, string | number | boolean | undefined>;
    },
  ): Promise<ApiSuccessEnvelope<T>> {
    return this.request<T>('PATCH', path, options?.query, options?.body, options?.headers);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
    body?: unknown,
    extraHeaders?: Readonly<Record<string, string>>,
  ): Promise<ApiSuccessEnvelope<T>> {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${cleanPath}`, 'http://placeholder.local');
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && String(value).length > 0) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    const targetUrl = this.baseUrl.startsWith('http')
      ? url.toString()
      : `${url.pathname}${url.search}`;

    const headers = new Headers({Accept: 'application/json'});
    if (extraHeaders) {
      for (const [key, value] of Object.entries(extraHeaders)) {
        if (value) headers.set(key, value);
      }
    }
    if (method !== 'GET') {
      const csrf = this.getCsrfToken?.();
      if (csrf) headers.set('x-csrf-token', csrf);
    }
    const hasBody = body !== undefined;
    if (hasBody && !headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }

    const response = await this.fetchImpl(targetUrl, {
      method,
      headers,
      credentials: 'include',
      ...(hasBody ? {body: JSON.stringify(body)} : {}),
    });

    const payload = (await response.json().catch(() => null)) as
      | ApiSuccessEnvelope<T>
      | ApiErrorEnvelope
      | null;

    if (!response.ok || !payload || !payload.ok) {
      const err = payload && !payload.ok ? payload.error : null;
      throw new ApiClientError(
        response.status,
        err?.code ?? 'HTTP_ERROR',
        err?.message ?? `שגיאת תקשורת מול השרת (${response.status}).`,
        payload?.meta?.requestId,
        err?.details,
      );
    }

    return payload;
  }
}
