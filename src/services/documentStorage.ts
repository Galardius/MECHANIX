/**
 * Independent Document Storage Adapter Contract.
 * Prepared for future Cloudflare R2 integration without storing large binary files in localStorage
 * and without displaying fake successful uploads in Demo mode.
 */

export type DocumentStorageProviderMode = 'metadata_only_demo' | 'r2';

export interface DocumentStorageCapability {
  readonly providerMode: DocumentStorageProviderMode;
  readonly binaryUploadAvailable: boolean;
  readonly binaryDownloadAvailable: boolean;
  readonly maxFileSizeBytes: number;
  readonly statusMessageHe: string;
}

export interface DocumentBinaryReference {
  readonly storageProvider: 'none' | 'r2_pending' | 'r2';
  readonly storageObjectKey?: string;
  readonly fileName?: string;
  readonly mimeType?: string;
  readonly fileSizeBytes?: number;
}

export interface DocumentStorageOperationResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly reference?: DocumentBinaryReference;
}

export interface DocumentStorageAdapter {
  getCapability(): DocumentStorageCapability;
  /**
   * Builds a future R2 object key following unit/category/docId isolation conventions.
   * Never uploads binary content in Demo mode.
   */
  buildObjectKey(params: {
    readonly unitId: string;
    readonly docId: string;
    readonly fileName: string;
  }): string;
  /**
   * Requests a presigned upload or direct binary upload when a remote R2 backend is active.
   * In Demo mode, explicitly declines binary persistence rather than faking an upload.
   */
  uploadDocumentBinary(params: {
    readonly docId: string;
    readonly file: File;
  }): Promise<DocumentStorageOperationResult>;
  getSignedDownloadUrl(storageObjectKey: string): Promise<{readonly ok: boolean; readonly url?: string; readonly error?: string}>;
  deleteDocumentBinary(storageObjectKey: string): Promise<{readonly ok: boolean; readonly error?: string}>;
}

const DEFAULT_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB planned R2 limit

function sanitizeFileNameForKey(name: string): string {
  return name
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120) || 'document.bin';
}

export class DemoDocumentStorageAdapter implements DocumentStorageAdapter {
  getCapability(): DocumentStorageCapability {
    return {
      providerMode: 'metadata_only_demo',
      binaryUploadAvailable: false,
      binaryDownloadAvailable: false,
      maxFileSizeBytes: DEFAULT_MAX_FILE_SIZE_BYTES,
      statusMessageHe:
        'מצב הדגמה מקומי: נשמרת מטא־דאטה והפניות טכניות בלבד. העלאת קבצים בינאריים לא נשמרת ב־localStorage ותופעל רק לאחר חיבור אחסון Cloudflare R2 בשרת הייצור.',
    };
  }

  buildObjectKey(params: {
    readonly unitId: string;
    readonly docId: string;
    readonly fileName: string;
  }): string {
    const cleanUnit = params.unitId.replace(/[^A-Za-z0-9_-]/g, '') || 'demo-unit';
    const cleanDoc = params.docId.replace(/[^A-Za-z0-9_-]/g, '') || 'doc';
    const cleanName = sanitizeFileNameForKey(params.fileName);
    return `units/${cleanUnit}/documents/${cleanDoc}/${cleanName}`;
  }

  async uploadDocumentBinary(params: {
    readonly docId: string;
    readonly file: File;
  }): Promise<DocumentStorageOperationResult> {
    return {
      ok: false,
      error: `העלאת הקובץ ״${params.file.name}״ לא בוצעה: אחסון קבצים בינאריים (Cloudflare R2) טרם חובר בסביבת ההדגמה המקומית. ניתן לשמור את פרטי המסמך, שם הקובץ או קישור הפניה טכנית בלבד.`,
    };
  }

  async getSignedDownloadUrl(
    _storageObjectKey: string,
  ): Promise<{readonly ok: boolean; readonly url?: string; readonly error?: string}> {
    return {
      ok: false,
      error: 'הורדת קבצים בינאריים תתאפשר לאחר הקמת אחסון Cloudflare R2 וחיבור שרת הייצור.',
    };
  }

  async deleteDocumentBinary(
    _storageObjectKey: string,
  ): Promise<{readonly ok: boolean; readonly error?: string}> {
    return {
      ok: false,
      error: 'מחיקת אובייקט בינארי אינה זמינה במצב הדגמה מקומי.',
    };
  }
}

export const documentStorageAdapter: DocumentStorageAdapter = new DemoDocumentStorageAdapter();
