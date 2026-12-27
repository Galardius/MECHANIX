import {MechanixApiClient} from './apiClient';
import {ApiMechanixService} from './apiRepository';
import {DemoMechanixService} from './demoRepository';
import type {MechanixDataService} from './types';

export type DataProviderMode = 'demo' | 'api';

/**
 * Explicit data provider factory.
 * Defaults to 'demo' until Stage 3 backend is approved and connected.
 * When mode === 'api', failures propagate directly and NEVER fall back to demo data.
 */
export function createMechanixDataService(
  mode: DataProviderMode = 'demo',
  apiClient?: MechanixApiClient,
): MechanixDataService {
  if (mode === 'api') {
    return new ApiMechanixService(apiClient ?? new MechanixApiClient());
  }
  return new DemoMechanixService();
}
