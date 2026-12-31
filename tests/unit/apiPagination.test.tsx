import * as React from 'react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {renderHook, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {ApiSuccessEnvelope} from '@shared/schemas/api';
import type {EquipmentRecord} from '@shared/types/domain';
import {
  useDepartmentsSummary,
  useEquipmentFamilies,
  useEquipmentList,
} from '@/hooks/useMechanixData';
import {ApiClientError, type MechanixApiClient} from '@/services/apiClient';
import {ApiMechanixService} from '@/services/apiRepository';
import {
  setMechanixDataServiceForTesting,
} from '@/services/providerFactory';
import type {MechanixDataService} from '@/services/types';

interface TestEquipmentDto {
  readonly eqId: string;
  readonly name: string;
  readonly family: string;
  readonly categoryName: string;
  readonly recordKind: 'individual' | 'group';
  readonly quantity: number;
  readonly manufacturer: string | null;
  readonly model: string | null;
  readonly serialNumber: string | null;
  readonly assetNumber: string | null;
  readonly qrCode: string | null;
  readonly status: EquipmentRecord['status'];
  readonly isUnscheduled: boolean;
  readonly unscheduledReason: string | null;
  readonly location: {
    readonly building: string;
    readonly floor: string | null;
    readonly department: string;
    readonly room: string | null;
  };
}

interface TestLocationDto {
  readonly locationId: string;
  readonly unitId: string;
  readonly building: string;
  readonly floor: string | null;
  readonly department: string;
  readonly room: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

function makeEq(eqId: string, family = 'מדחסים', department = 'אחזקה'): TestEquipmentDto {
  return {
    eqId,
    name: `ציוד ${eqId}`,
    family,
    categoryName: 'כללי',
    recordKind: 'individual',
    quantity: 1,
    manufacturer: null,
    model: null,
    serialNumber: null,
    assetNumber: null,
    qrCode: null,
    status: 'active',
    isUnscheduled: false,
    unscheduledReason: null,
    location: {building: 'בניין א', floor: null, department, room: null},
  };
}

function makeLoc(locationId: string): TestLocationDto {
  return {
    locationId,
    unitId: 'unit-1',
    building: 'בניין א',
    floor: null,
    department: `מחלקה ${locationId}`,
    room: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function envelope<T>(
  data: T,
  pagination?: {
    readonly page: number;
    readonly pageSize: number;
    readonly total: number;
    readonly totalPages: number;
  },
): ApiSuccessEnvelope<T> {
  return {
    ok: true,
    data,
    meta: {
      requestId: 'req-test',
      timestampIso: '2026-01-01T00:00:00.000Z',
      ...(pagination ? {pagination} : {}),
    },
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createMockClient(
  getImpl: (
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
  ) => Promise<ApiSuccessEnvelope<unknown>>,
): MechanixApiClient {
  return {
    get: vi.fn(getImpl),
  } as unknown as MechanixApiClient;
}

describe('ApiMechanixService parallel pagination', () => {
  it('fetches remaining equipment pages in parallel with max 4 in flight and preserves page order & dedupe', async () => {
    const totalPages = 10;
    let inFlight = 0;
    let maxInFlight = 0;
    const requestedPages: number[] = [];

    const client = createMockClient(async (path, query) => {
      expect(path).toBe('/equipment');
      const page = Number(query?.page ?? 1);
      requestedPages.push(page);

      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        // Resolve later pages faster to guarantee out-of-order completion.
        await delay(page === 1 ? 5 : (totalPages - page + 1) * 4);
        const rows =
          page === 2
            ? [makeEq('EQ-01'), makeEq('EQ-02-A'), makeEq('EQ-02-B')]
            : page === 4
              ? [makeEq('EQ-02-A'), makeEq('EQ-04-A')]
              : [makeEq(`EQ-${String(page).padStart(2, '0')}`)];
        return envelope(rows, {page, pageSize: 100, total: 1000, totalPages});
      } finally {
        inFlight -= 1;
      }
    });

    const service = new ApiMechanixService(client);
    const result = await service.getEquipmentList();

    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(4);
    expect(requestedPages[0]).toBe(1);
    expect(requestedPages).toHaveLength(totalPages);
    expect(result.map((r) => r.eqId)).toEqual([
      'EQ-01',
      'EQ-02-A',
      'EQ-02-B',
      'EQ-03',
      'EQ-04-A',
      'EQ-05',
      'EQ-06',
      'EQ-07',
      'EQ-08',
      'EQ-09',
      'EQ-10',
    ]);
  });

  it('fetches location pages in parallel with dedupe and stops gracefully when pagination meta is absent', async () => {
    let inFlight = 0;
    let maxInFlight = 0;

    const client = createMockClient(async (path, query) => {
      expect(path).toBe('/locations');
      const page = Number(query?.page ?? 1);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await delay(page === 1 ? 2 : (6 - page) * 5);
        if (page === 3) {
          return envelope([makeLoc('LOC-1'), makeLoc('LOC-3')]);
        }
        return envelope([makeLoc(`LOC-${page}`)], {
          page,
          pageSize: 100,
          total: 500,
          totalPages: 5,
        });
      } finally {
        inFlight -= 1;
      }
    });

    const service = new ApiMechanixService(client);
    const result = await service.getManagedLocations();

    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(4);
    // Page 3 has no pagination meta, so ordered assembly includes page 3 and stops (matching original loop).
    expect(result.map((r) => r.locationId)).toEqual(['LOC-1', 'LOC-2', 'LOC-3']);
  });

  it('handles single page, empty first page, and totalPages exceeding MAX_PAGINATION_PAGES', async () => {
    const emptyClient = createMockClient(async () =>
      envelope([], {page: 1, pageSize: 100, total: 0, totalPages: 3}),
    );
    const emptyService = new ApiMechanixService(emptyClient);
    expect(await emptyService.getEquipmentList()).toEqual([]);
    expect(emptyClient.get).toHaveBeenCalledTimes(1);

    const singleClient = createMockClient(async () =>
      envelope([makeEq('EQ-ONLY')], {page: 1, pageSize: 100, total: 1, totalPages: 1}),
    );
    const singleService = new ApiMechanixService(singleClient);
    expect((await singleService.getEquipmentList()).map((e) => e.eqId)).toEqual(['EQ-ONLY']);
    expect(singleClient.get).toHaveBeenCalledTimes(1);

    const overflowClient = createMockClient(async () =>
      envelope([makeEq('EQ-1')], {page: 1, pageSize: 100, total: 100100, totalPages: 1001}),
    );
    const overflowService = new ApiMechanixService(overflowClient);
    await expect(overflowService.getEquipmentList()).rejects.toMatchObject({
      status: 502,
      code: 'PAGINATION_LIMIT_EXCEEDED',
    });
    expect(overflowClient.get).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid equipment pagination metadata and honors shrinking/growing totalPages deterministically', async () => {
    const invalidClient = createMockClient(async () => envelope([makeEq('EQ-1')]));
    const invalidService = new ApiMechanixService(invalidClient);
    await expect(invalidService.getEquipmentList()).rejects.toMatchObject({
      status: 502,
      code: 'INVALID_RESPONSE',
    });

    // Growing totalPages: page 1 reports 2, page 2 reports 3 -> page 3 is fetched too.
    const growingClient = createMockClient(async (_path, query) => {
      const page = Number(query?.page ?? 1);
      const totalPages = page === 1 ? 2 : 3;
      return envelope([makeEq(`EQ-${page}`)], {page, pageSize: 100, total: 300, totalPages});
    });
    const growingService = new ApiMechanixService(growingClient);
    expect((await growingService.getEquipmentList()).map((e) => e.eqId)).toEqual([
      'EQ-1',
      'EQ-2',
      'EQ-3',
    ]);

    // Shrinking totalPages: page 1 reports 4, page 2 reports 2 -> assembly stops at page 2.
    const shrinkingClient = createMockClient(async (_path, query) => {
      const page = Number(query?.page ?? 1);
      const totalPages = page === 1 ? 4 : 2;
      return envelope([makeEq(`EQ-${page}`)], {page, pageSize: 100, total: 200, totalPages});
    });
    const shrinkingService = new ApiMechanixService(shrinkingClient);
    expect((await shrinkingService.getEquipmentList()).map((e) => e.eqId)).toEqual([
      'EQ-1',
      'EQ-2',
    ]);
  });

  it('fails the entire call without returning partial data when any page rejects', async () => {
    const requestedPages: number[] = [];
    const client = createMockClient(async (_path, query) => {
      const page = Number(query?.page ?? 1);
      requestedPages.push(page);
      await delay(page === 3 ? 2 : 12);
      if (page === 3) {
        throw new ApiClientError(500, 'SERVER_ERROR', 'שגיאת שרת בעמוד 3');
      }
      return envelope([makeEq(`EQ-${page}`)], {page, pageSize: 100, total: 900, totalPages: 9});
    });

    const service = new ApiMechanixService(client);
    await expect(service.getEquipmentList()).rejects.toMatchObject({
      status: 500,
      code: 'SERVER_ERROR',
    });
    // Should not have dispatched all remaining pages after page 3 failed.
    expect(requestedPages.length).toBeLessThan(9);
  });
});

describe('React Query derived summary cache reuse', () => {
  afterEach(() => {
    setMechanixDataServiceForTesting(null);
  });

  it('derives families and departments from the shared equipment list cache with a single fetch', async () => {
    const sampleEquipment: readonly EquipmentRecord[] = [
      {
        eqId: 'EQ-A',
        name: 'מדחס א',
        family: 'מדחסים',
        category: 'אוויר',
        recordKind: 'individual',
        quantity: 1,
        location: {building: 'בניין א', department: 'אחזקה'},
        status: 'active',
        isUnscheduled: false,
      },
      {
        eqId: 'EQ-B',
        name: 'משאבה ב',
        family: 'משאבות',
        category: 'מים',
        recordKind: 'group',
        quantity: 3,
        location: {building: 'בניין ב', department: 'תשתיות'},
        status: 'active',
        isUnscheduled: false,
      },
    ];

    const getEquipmentList = vi.fn(async () => sampleEquipment);
    const getEquipmentFamilies = vi.fn(async () => []);
    const getDepartmentsSummary = vi.fn(async () => []);

    setMechanixDataServiceForTesting({
      getEquipmentList,
      getEquipmentFamilies,
      getDepartmentsSummary,
    } as unknown as MechanixDataService);

    const queryClient = new QueryClient({
      defaultOptions: {queries: {retry: false, staleTime: 60_000}},
    });
    const wrapper = ({children}: {readonly children: React.ReactNode}) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const {result} = renderHook(
      () => ({
        equipment: useEquipmentList(),
        families: useEquipmentFamilies(),
        departments: useDepartmentsSummary(),
      }),
      {wrapper},
    );

    await waitFor(() => {
      expect(result.current.equipment.isSuccess).toBe(true);
      expect(result.current.families.isSuccess).toBe(true);
      expect(result.current.departments.isSuccess).toBe(true);
    });

    expect(getEquipmentList).toHaveBeenCalledTimes(1);
    expect(getEquipmentFamilies).not.toHaveBeenCalled();
    expect(getDepartmentsSummary).not.toHaveBeenCalled();
    expect(result.current.families.data?.map((f) => f.name).sort()).toEqual([
      'מדחסים',
      'משאבות',
    ]);
    expect(result.current.departments.data?.map((d) => d.department).sort()).toEqual([
      'אחזקה',
      'תשתיות',
    ]);
  });
});
