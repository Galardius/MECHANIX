import {describe, expect, it} from 'vitest';
import {
  DEMO_INSPECTION_DRAFTS_STORAGE_KEY,
  buildInspectionDraftKey,
  createDemoInspectionDraftRepository,
} from '@/services/demoInspectionDraftRepository';

function createMemoryStorage(options?: {readonly throwOnSet?: boolean}): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      if (options?.throwOnSet) {
        throw new Error('QuotaExceededError');
      }
      map.set(key, value);
    },
  };
}

describe('demoInspectionDraftRepository', () => {
  it('saves, lists, isolates by user/template/equipment, and deletes drafts', () => {
    const storage = createMemoryStorage();
    const repo = createDemoInspectionDraftRepository(() => storage);

    const saved = repo.saveDraft({
      userId: 'demo-tech-1',
      eqId: 'AC-OR-01',
      templateId: 'demo-tpl-single',
      inspectionDate: '2026-12-26',
      technicianName: 'טכנאי א',
      items: [{index: 0, value: 'pass', note: 'תקין'}],
      generalNotes: 'הערת טיוטה',
    });

    expect(saved.ok).toBe(true);
    expect(storage.getItem(DEMO_INSPECTION_DRAFTS_STORAGE_KEY)).not.toBeNull();
    expect(storage.getItem('mechanix_2_ui_prefs_v1')).toBeNull();

    // Isolated by equipment ID
    expect(repo.getDraft('demo-tech-1', 'demo-tpl-single', 'ELV-MAIN')).toBeNull();
    // Isolated by template ID
    expect(repo.getDraft('demo-tech-1', 'demo-tpl-group', 'AC-OR-01')).toBeNull();
    // Isolated by user ID
    expect(repo.listDrafts('demo-tech-2')).toHaveLength(0);

    const loaded = repo.getDraft('demo-tech-1', 'demo-tpl-single', 'AC-OR-01');
    expect(loaded?.generalNotes).toBe('הערת טיוטה');
    expect(loaded?.draftKey).toBe(
      buildInspectionDraftKey('demo-tech-1', 'demo-tpl-single', 'AC-OR-01'),
    );

    expect(repo.deleteDraft('demo-tech-1', 'demo-tpl-single', 'AC-OR-01')).toBe(true);
    expect(repo.listDrafts('demo-tech-1')).toHaveLength(0);
  });

  it('returns ok: false when storage fails instead of claiming success', () => {
    const failingStorage = createMemoryStorage({throwOnSet: true});
    const repo = createDemoInspectionDraftRepository(() => failingStorage);

    const res = repo.saveDraft({
      userId: 'demo-tech-1',
      eqId: 'AC-OR-01',
      templateId: 'demo-tpl-single',
      inspectionDate: '2026-12-26',
      technicianName: 'טכנאי א',
      items: [{index: 0, value: 'pass', note: ''}],
      generalNotes: '',
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.length).toBeGreaterThan(0);
    }
  });
});
