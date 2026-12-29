import {MechanixApiClient} from './apiClient';
import {ApiMechanixService} from './apiRepository';
import {readBrowserCookie} from './authClient';
import type {MechanixDataService} from './types';

export type DataProviderMode = 'demo' | 'api';

export class DataProviderConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DataProviderConfigError';
  }
}

/**
 * Resolves client data provider mode from Vite env vars.
 * In production (env.PROD === true), fails closed when VITE_DATA_MODE is missing,
 * empty, whitespace, or non-string. Defaults to 'demo' in development and test.
 * Fails closed on any invalid value (never falls back silently).
 */
export function resolveDataProviderMode(
  env: Readonly<Record<string, unknown>> = import.meta.env,
): DataProviderMode {
  const raw =
    typeof env.VITE_DATA_MODE === 'string' ? env.VITE_DATA_MODE.trim().toLowerCase() : '';
  if (raw === '') {
    if (env.PROD === true) {
      throw new DataProviderConfigError(
        'ערך VITE_DATA_MODE חסר בסביבת production. נדרש להגדיר במפורש "api" או "demo".',
      );
    }
    return 'demo';
  }
  if (raw === 'demo') {
    return 'demo';
  }
  if (raw === 'api') {
    return 'api';
  }
  throw new DataProviderConfigError('ערך VITE_DATA_MODE אינו תקין. נדרש "demo" או "api".');
}

/**
 * Lazily loads DemoMechanixService (and its fixtures/operational store) via dynamic import
 * so production `VITE_DATA_MODE=api` builds never bundle demo fixtures into the main chunk.
 */
function createLazyDemoService(): MechanixDataService {
  let instancePromise: Promise<MechanixDataService> | null = null;
  const load = (): Promise<MechanixDataService> => {
    if (!instancePromise) {
      instancePromise = import('./demoRepository').then(
        (mod) => new mod.DemoMechanixService(),
      );
    }
    return instancePromise;
  };

  return new Proxy({} as MechanixDataService, {
    get(_target, prop: string | symbol) {
      if (prop === 'then') return undefined;
      return (...args: readonly unknown[]) =>
        load().then((svc) => {
          const fn = Reflect.get(svc, prop) as (...params: readonly unknown[]) => unknown;
          return Reflect.apply(fn, svc, [...args]);
        });
    },
  });
}

/**
 * Explicit data provider factory.
 * Defaults to 'demo' when called without an explicit mode argument.
 * When mode === 'api', failures propagate directly and NEVER fall back to demo data.
 */
export function createMechanixDataService(
  mode: DataProviderMode = 'demo',
  apiClient?: MechanixApiClient,
): MechanixDataService {
  if (mode === 'api') {
    return new ApiMechanixService(
      apiClient ??
        new MechanixApiClient({
          getCsrfToken: () => readBrowserCookie('mechanix_csrf'),
        }),
    );
  }
  return createLazyDemoService();
}

let activeService: MechanixDataService | null = null;
let overrideService: MechanixDataService | null = null;

/**
 * Central runtime resolver used by hooks and feature modules.
 * Resolves VITE_DATA_MODE once per session and binds CSRF cookie automatically in 'api' mode.
 */
export function getMechanixDataService(): MechanixDataService {
  if (overrideService) {
    return overrideService;
  }
  if (!activeService) {
    activeService = createMechanixDataService(resolveDataProviderMode());
  }
  return activeService;
}

export function resetMechanixDataService(): void {
  activeService = null;
  overrideService = null;
}

export function setMechanixDataServiceForTesting(service: MechanixDataService | null): void {
  overrideService = service;
}
