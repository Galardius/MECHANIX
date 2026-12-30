import {getNow} from '@shared/domain/clock';
import type {InspectionItemAnswer} from '@shared/domain/inspectionRules';

/**
 * Isolated demonstration storage key for inspection form drafts.
 * Deliberately kept separate from appearance preferences (`mechanix_2_ui_prefs_v1`)
 * and from any future production storage or original fixture data.
 */
export const DEMO_INSPECTION_DRAFTS_STORAGE_KEY = 'mechanix_2_demo_inspection_drafts_v1';

export interface InspectionDraftSnapshot {
  readonly draftKey: string;
  readonly userId: string;
  readonly eqId: string;
  readonly templateId: string;
  readonly inspectionDate: string;
  readonly technicianName: string;
  readonly items: readonly InspectionItemAnswer[];
  readonly generalNotes: string;
  readonly savedAtIso: string;
}

export type SaveDraftResult =
  | {readonly ok: true; readonly draft: InspectionDraftSnapshot}
  | {readonly ok: false; readonly error: string};

export interface InspectionDraftRepository {
  listDrafts(userId: string): readonly InspectionDraftSnapshot[];
  getDraft(userId: string, templateId: string, eqId: string): InspectionDraftSnapshot | null;
  saveDraft(
    input: Omit<InspectionDraftSnapshot, 'draftKey' | 'savedAtIso'>,
  ): SaveDraftResult;
  deleteDraft(userId: string, templateId: string, eqId: string): boolean;
}

export function buildInspectionDraftKey(
  userId: string,
  templateId: string,
  eqId: string,
): string {
  const safeEqId = eqId.trim() || '__unassigned__';
  return `${userId}::${templateId}::${safeEqId}`;
}

function readDraftMap(
  storage: Storage | null,
  key: string,
): {readonly ok: true; readonly data: Record<string, InspectionDraftSnapshot>} | {readonly ok: false; readonly error: string} {
  if (!storage) {
    return {ok: false, error: 'אחסון מקומי אינו זמין בסביבה זו.'};
  }
  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return {ok: true, data: {}};
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {ok: true, data: {}};
    }
    return {ok: true, data: parsed as Record<string, InspectionDraftSnapshot>};
  } catch {
    return {ok: false, error: 'לא ניתן לקרוא את מאגר הטיוטות המקומי.'};
  }
}

function getBrowserLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createDemoInspectionDraftRepository(
  storageProvider: () => Storage | null = getBrowserLocalStorage,
  storageKey: string = DEMO_INSPECTION_DRAFTS_STORAGE_KEY,
): InspectionDraftRepository {
  return {
    listDrafts(userId: string): readonly InspectionDraftSnapshot[] {
      const read = readDraftMap(storageProvider(), storageKey);
      if (!read.ok) {
        return [];
      }
      return Object.values(read.data)
        .filter((d) => d && d.userId === userId)
        .sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
    },

    getDraft(
      userId: string,
      templateId: string,
      eqId: string,
    ): InspectionDraftSnapshot | null {
      const read = readDraftMap(storageProvider(), storageKey);
      if (!read.ok) {
        return null;
      }
      const draftKey = buildInspectionDraftKey(userId, templateId, eqId);
      return read.data[draftKey] ?? null;
    },

    saveDraft(input): SaveDraftResult {
      const storage = storageProvider();
      const read = readDraftMap(storage, storageKey);
      if (!storage || !read.ok) {
        return {
          ok: false,
          error: read.ok ? 'אחסון מקומי אינו זמין בסביבה זו.' : read.error,
        };
      }

      const draftKey = buildInspectionDraftKey(
        input.userId,
        input.templateId,
        input.eqId,
      );
      const draft: InspectionDraftSnapshot = {
        draftKey,
        userId: input.userId,
        eqId: input.eqId,
        templateId: input.templateId,
        inspectionDate: input.inspectionDate,
        technicianName: input.technicianName,
        items: input.items.map((item) => ({
          index: item.index,
          value: item.value,
          note: item.note,
        })),
        generalNotes: input.generalNotes,
        savedAtIso: getNow().toISOString(),
      };

      const nextMap: Record<string, InspectionDraftSnapshot> = {
        ...read.data,
        [draftKey]: draft,
      };

      try {
        storage.setItem(storageKey, JSON.stringify(nextMap));
        return {ok: true, draft};
      } catch {
        return {
          ok: false,
          error: 'שמירת הטיוטה נכשלה עקב מגבלת אחסון או הרשאה.',
        };
      }
    },

    deleteDraft(userId: string, templateId: string, eqId: string): boolean {
      const storage = storageProvider();
      const read = readDraftMap(storage, storageKey);
      if (!storage || !read.ok) {
        return false;
      }
      const draftKey = buildInspectionDraftKey(userId, templateId, eqId);
      if (!(draftKey in read.data)) {
        return true;
      }
      const nextMap = {...read.data};
      delete nextMap[draftKey];
      try {
        storage.setItem(storageKey, JSON.stringify(nextMap));
        return true;
      } catch {
        return false;
      }
    },
  };
}

export const demoInspectionDraftRepository: InspectionDraftRepository =
  createDemoInspectionDraftRepository();
