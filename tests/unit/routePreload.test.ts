import {describe, expect, it, vi} from 'vitest';
import {
  MAIN_IDLE_PRELOAD_PATHS,
  ROUTE_PRELOADERS,
  createRoutePreloader,
  scheduleIdlePreload,
} from '@/routes/preload';

describe('route preload registry', () => {
  it('covers all lazy routes and keeps Dashboard eager', () => {
    const keys = Object.keys(ROUTE_PRELOADERS);
    expect(keys).not.toContain('/');
    expect(MAIN_IDLE_PRELOAD_PATHS).toEqual([
      '/equipment',
      '/maintenance',
      '/inspections',
      '/tasks',
    ]);
    for (const path of MAIN_IDLE_PRELOAD_PATHS) {
      expect(typeof ROUTE_PRELOADERS[path]).toBe('function');
    }
    expect(keys).toEqual(
      expect.arrayContaining([
        '/maintenance',
        '/maintenance/specs',
        '/tasks',
        '/equipment',
        '/equipment/$id',
        '/inspections',
        '/knowledge',
        '/documents',
        '/contacts',
        '/reports',
        '/settings',
        '/settings/appearance',
        '/notifications',
        '/profile',
        '/login',
      ]),
    );
  });

  it('preloads each route chunk at most once and ignores unknown or eager paths', () => {
    const eqLoader = vi.fn(() => Promise.resolve({default: () => null}));
    const maintLoader = vi.fn(() => Promise.resolve({default: () => null}));
    const preload = createRoutePreloader({
      '/equipment': eqLoader,
      '/maintenance': maintLoader,
    });

    preload('/');
    preload('/non-existent');
    preload('/equipment');
    preload('/equipment');
    preload('/equipment');
    preload('/maintenance');
    preload('/maintenance');

    expect(eqLoader).toHaveBeenCalledTimes(1);
    expect(maintLoader).toHaveBeenCalledTimes(1);
  });

  it('swallows rejected and synchronously throwing loaders without retrying', async () => {
    const rejectingLoader = vi.fn(() => Promise.reject(new Error('network down')));
    const throwingLoader = vi.fn(() => {
      throw new Error('sync boom');
    });
    const preload = createRoutePreloader({
      '/reports': rejectingLoader,
      '/documents': throwingLoader,
    });

    expect(() => preload('/reports')).not.toThrow();
    expect(() => preload('/reports')).not.toThrow();
    expect(() => preload('/documents')).not.toThrow();
    expect(() => preload('/documents')).not.toThrow();

    await Promise.resolve();
    await Promise.resolve();

    expect(rejectingLoader).toHaveBeenCalledTimes(1);
    expect(throwingLoader).toHaveBeenCalledTimes(1);
  });

  it('uses requestIdleCallback when available and cancels on cleanup', () => {
    let idleCallback: (() => void) | undefined;
    const cancelIdleCallback = vi.fn();
    const requestIdleCallback = vi.fn((cb: () => void) => {
      idleCallback = cb;
      return 42;
    });
    const setTimeoutSpy = vi.fn(() => 7);
    const clearTimeoutSpy = vi.fn();
    const preload = vi.fn();

    const cleanup = scheduleIdlePreload(preload, MAIN_IDLE_PRELOAD_PATHS, {
      requestIdleCallback,
      cancelIdleCallback,
      setTimeout: setTimeoutSpy,
      clearTimeout: clearTimeoutSpy,
    });

    expect(requestIdleCallback).toHaveBeenCalledTimes(1);
    expect(setTimeoutSpy).not.toHaveBeenCalled();
    expect(preload).not.toHaveBeenCalled();

    idleCallback?.();
    expect(preload.mock.calls.map(([path]) => path)).toEqual(MAIN_IDLE_PRELOAD_PATHS);

    cleanup();
    expect(cancelIdleCallback).toHaveBeenCalledWith(42);
    expect(clearTimeoutSpy).not.toHaveBeenCalled();
  });

  it('falls back to setTimeout when requestIdleCallback is unavailable', () => {
    let timeoutCallback: (() => void) | undefined;
    const setTimeoutSpy = vi.fn((cb: () => void) => {
      timeoutCallback = cb;
      return 99;
    });
    const clearTimeoutSpy = vi.fn();
    const preload = vi.fn();

    const cleanup = scheduleIdlePreload(preload, MAIN_IDLE_PRELOAD_PATHS, {
      setTimeout: setTimeoutSpy,
      clearTimeout: clearTimeoutSpy,
    });

    expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(preload).not.toHaveBeenCalled();

    timeoutCallback?.();
    expect(preload.mock.calls.map(([path]) => path)).toEqual(MAIN_IDLE_PRELOAD_PATHS);

    cleanup();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(99);
  });
});
