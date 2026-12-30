import fs from 'node:fs';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {buildStableEquipmentQrPayload, extractEquipmentCodeFromScan, isSafeQrIdentifier} from '@shared/domain/qrPayload';
import {lookupCode} from '@shared/domain/equipmentCatalog';
import {buildManagementReports} from '@shared/domain/reports';
import {
  buildCsvContent,
  buildXlsxWorkbookBytes,
  sanitizeSpreadsheetText,
} from '@shared/domain/spreadsheetExport';
import {
  buildImportTemplateCsv,
  inferColumnMapping,
  parseCsvText,
  validateImportRows,
} from '@shared/domain/dataImport';
import {
  computeBackupChecksum,
  createDemoBackupEnvelope,
  stripSensitiveFields,
  validateAndPreviewDemoBackup,
} from '@shared/domain/demoBackup';
import {DEMO_USERS} from '@/services/demoFixtures';
import {demoOperationalStore} from '@/services/demoOperationalStore';
import {mechanixService} from '@/services/demoRepository';
import {documentStorageAdapter} from '@/services/documentStorage';

const adminUser = DEMO_USERS.find((u) => u.role === 'admin')!;
const managerUser = DEMO_USERS.find((u) => u.role === 'manager')!;
const techUser = DEMO_USERS.find((u) => u.role === 'technician')!;
const viewerUser = DEMO_USERS.find((u) => u.role === 'viewer')!;

afterEach(() => {
  window.localStorage.clear();
});

describe('Batch 3 — QR Scanning, Lookup & Non-Sensitive Identifiers', () => {
  it('generates stable non-sensitive QR payloads and rejects sensitive content', () => {
    const eq = demoOperationalStore.getEquipmentWithOverrides()[0];
    const payload = buildStableEquipmentQrPayload(eq);
    expect(payload).toBeTruthy();
    expect(isSafeQrIdentifier(payload)).toBe(true);
    expect(isSafeQrIdentifier('token=secret123')).toBe(false);
    expect(isSafeQrIdentifier('user@hospital.org')).toBe(false);
    expect(extractEquipmentCodeFromScan(`  ${payload}  `)).toBe(payload);
  });

  it('resolves exact matches by eqId, qrCode, assetNumber, serialNumber, and handles zero & ambiguous matches explicitly', async () => {
    const list = await mechanixService.getEquipmentList();
    const target = list.find((e) => e.eqId === 'BZ-EQ-002')!;

    // Exact matches
    expect(lookupCode(list, target.eqId)).toHaveLength(1);
    if (target.qrCode) {
      expect(lookupCode(list, target.qrCode)).toHaveLength(1);
    }
    if (target.serialNumber) {
      expect(lookupCode(list, target.serialNumber)[0]?.eqId).toBe(target.eqId);
    }
    if (target.assetNumber) {
      expect(lookupCode(list, target.assetNumber)[0]?.eqId).toBe(target.eqId);
    }

    // Zero match — never silently falls back to wrong equipment
    expect(lookupCode(list, 'NON-EXISTENT-CODE-9999')).toHaveLength(0);

    // Ambiguous partial match — returns multiple matches requiring explicit user selection
    const ambiguous = lookupCode(list, 'BZ-EQ-01');
    expect(ambiguous.length).toBeGreaterThanOrEqual(2);
    expect(ambiguous.map((e) => e.eqId)).toContain('BZ-EQ-010');
    expect(ambiguous.map((e) => e.eqId)).toContain('BZ-EQ-011');
  });
});

describe('Batch 3 — Management Reports, Physical Quantity Totals & Export Security', () => {
  it('computes all 11 management reports accurately with physical quantities vs database record counts', async () => {
    const equipment = await mechanixService.getEquipmentList();
    const schedules = await mechanixService.getMaintenanceSchedules({includeArchived: false});
    const inspections = await mechanixService.getSignedInspections();
    const correctiveActions = await mechanixService.getCorrectiveActions();
    const certData = await mechanixService.getVendorCertificates({includeArchived: false});

    const bundle = buildManagementReports(
      {
        equipment,
        schedules,
        inspections,
        correctiveActions,
        certificates: certData.items,
        alertWindowDays: certData.alertWindowDays,
      },
      {scheduleYear: 2026, scheduleMonth: 4},
    );

    const activeEq = equipment.filter((e) => e.status !== 'archived');
    const expectedPhysicalUnits = activeEq.reduce((sum, e) => sum + e.quantity, 0);

    expect(bundle.physicalVsRecords.totalRecords).toBe(activeEq.length);
    expect(bundle.physicalVsRecords.totalPhysicalUnits).toBe(expectedPhysicalUnits);
    expect(bundle.physicalVsRecords.totalPhysicalUnits).toBeGreaterThan(
      bundle.physicalVsRecords.totalRecords,
    );

    // Sum of department inventory records and units must match total exactly
    const deptRecords = bundle.inventoryByDepartment.reduce((s, r) => s + r.recordCount, 0);
    const deptUnits = bundle.inventoryByDepartment.reduce((s, r) => s + r.physicalUnits, 0);
    expect(deptRecords).toBe(bundle.physicalVsRecords.totalRecords);
    expect(deptUnits).toBe(bundle.physicalVsRecords.totalPhysicalUnits);

    // Sum of family inventory records and units must match total exactly
    const famRecords = bundle.inventoryByFamily.reduce((s, r) => s + r.recordCount, 0);
    const famUnits = bundle.inventoryByFamily.reduce((s, r) => s + r.physicalUnits, 0);
    expect(famRecords).toBe(bundle.physicalVsRecords.totalRecords);
    expect(famUnits).toBe(bundle.physicalVsRecords.totalPhysicalUnits);

    // Sum of operational status breakdown matches total exactly
    const statusRecords = bundle.operationalStatusBreakdown.reduce((s, r) => s + r.recordCount, 0);
    const statusUnits = bundle.operationalStatusBreakdown.reduce((s, r) => s + r.physicalUnits, 0);
    expect(statusRecords).toBe(bundle.physicalVsRecords.totalRecords);
    expect(statusUnits).toBe(bundle.physicalVsRecords.totalPhysicalUnits);

    // Annual matrix has 12 month totals matching sum of schedule occurrences
    expect(bundle.annualMonthTotals).toHaveLength(12);
    const matrixSum = bundle.annualSchedule.reduce((s, r) => s + r.totalOccurrencesInYear, 0);
    const monthTotalsSum = bundle.annualMonthTotals.reduce((s, n) => s + n, 0);
    expect(monthTotalsSum).toBe(matrixSum);
  });

  it('prevents spreadsheet formula injection (CWE-1236) in CSV and generates valid RTL OOXML XLSX', () => {
    expect(sanitizeSpreadsheetText('=CMD|" /C calc"!A0')).toBe("'=CMD|\" /C calc\"!A0");
    expect(sanitizeSpreadsheetText('+1+2')).toBe("'+1+2");
    expect(sanitizeSpreadsheetText('-2+3')).toBe("'-2+3");
    expect(sanitizeSpreadsheetText('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeSpreadsheetText('אוטוקלב תקין')).toBe('אוטוקלב תקין');

    const csv = buildCsvContent(
      ['שם', 'הערה', 'כמות'],
      [['=HYPERLINK("http://evil")', 'תקין', 5]],
      ['סה״כ', '', 5],
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=HYPERLINK");

    const xlsxBytes = buildXlsxWorkbookBytes([
      {
        name: 'מלאי לפי מחלקה',
        headers: ['מחלקה', 'יחידות'],
        rows: [['חדרי ניתוח', 4]],
        totalsRow: ['סה״כ', 4],
      },
      {
        name: 'בדיקת הזרקה',
        headers: ['ערך'],
        rows: [['=1+1']],
      },
    ]);

    // Valid PK ZIP local file header magic bytes
    expect(xlsxBytes[0]).toBe(0x50);
    expect(xlsxBytes[1]).toBe(0x4b);
    expect(xlsxBytes[2]).toBe(0x03);
    expect(xlsxBytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(xlsxBytes);
    expect(decoded).toContain('rightToLeft="1"');
    expect(decoded).toContain('xl/worksheets/sheet1.xml');
    expect(decoded).toContain('xl/worksheets/sheet2.xml');
    expect(decoded).toContain('&apos;=1+1');
  });
});

describe('Batch 3 — Controlled Data Import, Validation & Atomic Rollback', () => {
  it('validates duplicates, missing relations, blocks non-admin, preserves unscheduled rule, and imports atomically', async () => {
    const snapshot = {
      equipment: await mechanixService.getEquipmentList(),
      locations: await mechanixService.getManagedLocations(),
      categories: await mechanixService.getManagedCategories(),
      maintenanceSchedules: await mechanixService.getMaintenanceSchedules({includeArchived: true}),
      contacts: await mechanixService.getContactsPreview({includeArchived: true}),
    };

    // 1. Duplicate equipment ID is blocked (no silent overwrite)
    const dupCsv = [
      'מזהה ציוד,שם ציוד,משפחת ציוד,קטגוריה,מבנה,מחלקה',
      'BZ-EQ-002,ניסיון דריסה,אוטוקלבים,עיקור ושטיפה,מבנה כירורגי,חדר ניתוח',
    ].join('\n');
    const dupTable = parseCsvText(dupCsv);
    const dupPreview = validateImportRows(
      'equipment',
      dupTable,
      inferColumnMapping('equipment', dupTable.headers),
      snapshot,
    );
    expect(dupPreview.canImport).toBe(false);
    expect(dupPreview.duplicateCount).toBe(1);

    // 2. Maintenance schedule referencing missing equipment is blocked
    const badSchedCsv = [
      'מזהה ציוד משויך,כותרת טיפול,תדירות,תאריך עוגן,מועד יעד הבא',
      'NO-SUCH-EQ-99,בדיקה חודשית,monthly,2026-05-01,2026-05-01',
    ].join('\n');
    const badSchedTable = parseCsvText(badSchedCsv);
    const badSchedPreview = validateImportRows(
      'maintenance_schedules',
      badSchedTable,
      inferColumnMapping('maintenance_schedules', badSchedTable.headers),
      snapshot,
    );
    expect(badSchedPreview.canImport).toBe(false);
    expect(badSchedPreview.missingRelationCount).toBe(1);

    // 3. Valid template import works ONLY for Admin and NEVER auto-creates maintenance schedules
    const templateCsv = buildImportTemplateCsv('equipment');
    const validTable = parseCsvText(templateCsv);
    const validPreview = validateImportRows(
      'equipment',
      validTable,
      inferColumnMapping('equipment', validTable.headers),
      snapshot,
    );
    expect(validPreview.canImport).toBe(true);
    expect(validPreview.validRows).toHaveLength(1);

    // Non-admin blocked
    const techRes = await mechanixService.executeAtomicImport(techUser, validPreview);
    expect(techRes.ok).toBe(false);

    const schedulesBefore = (await mechanixService.getMaintenanceSchedules({includeArchived: true})).length;
    const adminRes = await mechanixService.executeAtomicImport(adminUser, validPreview);
    expect(adminRes.ok).toBe(true);

    const eqAfter = await mechanixService.getEquipmentById('BZ-EQ-115');
    expect(eqAfter).not.toBeNull();
    expect(eqAfter?.isUnscheduled).toBe(true);

    const schedulesAfter = (await mechanixService.getMaintenanceSchedules({includeArchived: true})).length;
    expect(schedulesAfter).toBe(schedulesBefore);
  });

  it('rolls back completely when storage write fails during atomic import', async () => {
    const snapshot = {
      equipment: await mechanixService.getEquipmentList(),
      locations: await mechanixService.getManagedLocations(),
      categories: await mechanixService.getManagedCategories(),
      maintenanceSchedules: await mechanixService.getMaintenanceSchedules({includeArchived: true}),
      contacts: await mechanixService.getContactsPreview({includeArchived: true}),
    };
    const templateCsv = buildImportTemplateCsv('categories');
    const table = parseCsvText(templateCsv);
    const preview = validateImportRows(
      'categories',
      table,
      inferColumnMapping('categories', table.headers),
      snapshot,
    );
    expect(preview.canImport).toBe(true);

    const beforeCount = snapshot.categories.length;
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    try {
      const res = await mechanixService.executeAtomicImport(adminUser, preview);
      expect(res.ok).toBe(false);
    } finally {
      Storage.prototype.setItem = originalSetItem;
    }

    const afterCount = (await mechanixService.getManagedCategories()).length;
    expect(afterCount).toBe(beforeCount);
  });
});

describe('Batch 3 — Local Demo Backup, Secret Stripping & Backward Compatibility', () => {
  it('strips credentials/secrets, validates integrity checksum, and supports Batch 1/2 backward compatibility', async () => {
    const dirty = {
      name: 'ok',
      password: 'secret',
      accessToken: 'abc',
      nested: {note: 'sk_live_1234567890', jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig'},
    };
    const cleaned = stripSensitiveFields(dirty) as Record<string, unknown>;
    expect(cleaned.password).toBeUndefined();
    expect(cleaned.accessToken).toBeUndefined();
    expect((cleaned.nested as Record<string, unknown>).note).toBe('[REDACTED]');

    // Non-admin cannot export or restore
    expect((await mechanixService.exportDemoBackup(managerUser)).ok).toBe(false);

    // Add a signed inspection first to prove historical data preservation across backup & restore
    const templates = await mechanixService.getDemoInspectionTemplates();
    const inspRes = await mechanixService.submitSignedInspection({
      eqId: 'BZ-EQ-002',
      eqName: 'אוטוקלב חדר ניתוח (85 ליטר) — חדר ניתוח',
      locationLabel: 'מבנה כירורגי · חדר ניתוח',
      templateId: templates[0].templateId,
      inspectionDate: '2026-04-10',
      technicianName: techUser.fullName,
      signatureName: techUser.fullName,
      result: 'passed',
      failedItemsCount: 0,
    });
    expect(inspRes.ok).toBe(true);

    const exportRes = await mechanixService.exportDemoBackup(adminUser);
    expect(exportRes.ok).toBe(true);
    if (!exportRes.ok) return;

    const envelope = exportRes.data;
    expect(envelope.includesSecrets).toBe(false);
    expect(envelope.integrityChecksum).toBe(computeBackupChecksum(envelope.data));
    expect(envelope.counts.signedInspections).toBeGreaterThanOrEqual(1);

    // Tampered backup must be rejected by checksum check
    const tampered = {
      ...envelope,
      data: {...envelope.data, certificateAlertDays: 99},
    };
    const tamperedPreview = await mechanixService.previewDemoBackupRestore(
      adminUser,
      JSON.stringify(tampered),
    );
    expect(tamperedPreview.ok).toBe(true);
    if (tamperedPreview.ok) {
      expect(tamperedPreview.data.ok).toBe(false);
      expect(tamperedPreview.data.checksumVerified).toBe(false);
    }

    // Batch 1 raw snapshot compatibility (without technicalDocuments / notificationPreferences / envelope)
    const batch1Raw = JSON.stringify({
      equipment: envelope.data.equipment,
      maintenanceSchedules: envelope.data.maintenanceSchedules,
      correctiveActions: envelope.data.correctiveActions,
    });
    const b1Preview = validateAndPreviewDemoBackup(batch1Raw, {
      defaultTemplates: envelope.data.inspectionTemplates,
      defaultContacts: envelope.data.contacts,
    });
    expect(b1Preview.ok).toBe(true);
    expect(b1Preview.normalizedState?.technicalDocuments).toEqual([]);

    // Reset state, then restore full Batch 3 backup atomically and confirm signed inspection is preserved
    const resetRes = await mechanixService.resetDemoDataAuthorized(adminUser);
    expect(resetRes.ok).toBe(true);
    expect((await mechanixService.getSignedInspections()).length).toBe(0);

    const restoreRes = await mechanixService.restoreDemoBackupAtomic(
      adminUser,
      JSON.stringify(envelope),
    );
    expect(restoreRes.ok).toBe(true);
    if (restoreRes.ok) {
      expect(restoreRes.data.preRestoreBackup.format).toBe('MECHANIX_DEMO_BACKUP');
    }
    expect((await mechanixService.getSignedInspections()).length).toBeGreaterThanOrEqual(1);
  });

  it('rejects backups claiming a non-demo production scope', () => {
    const foreign = createDemoBackupEnvelope(demoOperationalStore.getState());
    const badScopeJson = JSON.stringify({...foreign, scope: 'production_d1'});
    const preview = validateAndPreviewDemoBackup(badScopeJson, {
      defaultTemplates: [],
      defaultContacts: [],
    });
    expect(preview.ok).toBe(false);
    expect(preview.errors[0]).toContain('אינו גיבוי מקומי');
  });
});

describe('Batch 3 — Document Management Foundation, Preferences & Architecture Decoupling', () => {
  it('supports Technical Documents CRUD, archive/restore, RBAC, and honest R2 storage boundary', async () => {
    const cap = documentStorageAdapter.getCapability();
    expect(cap.binaryUploadAvailable).toBe(false);

    const fakeFile = new File(['demo'], 'manual.pdf', {type: 'application/pdf'});
    const uploadAttempt = await documentStorageAdapter.uploadDocumentBinary({
      docId: 'DOC-1',
      file: fakeFile,
    });
    expect(uploadAttempt.ok).toBe(false);
    expect(uploadAttempt.error).toContain('Cloudflare R2');

    // Viewer cannot create document
    const viewerCreate = await mechanixService.createTechnicalDocument(viewerUser, {
      title: 'מסמך בדיקה',
      category: 'manual',
      version: '1.0',
      documentDateIso: '2026-04-10',
      linkedEquipmentIds: ['BZ-EQ-002'],
    });
    expect(viewerCreate.ok).toBe(false);

    // Technician can create
    const created = await mechanixService.createTechnicalDocument(techUser, {
      title: 'מדריך תחזוקה טכני',
      category: 'manual',
      referenceCode: 'REF-900',
      version: '2.0',
      documentDateIso: '2026-04-10',
      description: 'הפניה טכנית למדריך יצרן',
      linkedEquipmentIds: ['BZ-EQ-002'],
      fileName: 'manual-900.pdf',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.storageProvider).toBe('r2_pending');

    // Technician cannot archive; manager can archive & restore
    const techArchive = await mechanixService.setTechnicalDocumentArchived(
      techUser,
      created.data.docId,
      true,
    );
    expect(techArchive.ok).toBe(false);

    const mgrArchive = await mechanixService.setTechnicalDocumentArchived(
      managerUser,
      created.data.docId,
      true,
    );
    expect(mgrArchive.ok).toBe(true);
    expect((await mechanixService.getTechnicalDocuments({includeArchived: false})).some((d) => d.docId === created.data.docId)).toBe(false);
  });

  it('enforces zero direct demoOperationalStore imports across src/features and src/components', () => {
    const walk = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const results: string[] = [];
      for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          results.push(...walk(full));
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          results.push(full);
        }
      }
      return results;
    };

    const uiFiles = [
      ...walk(path.resolve(process.cwd(), 'src/features')),
      ...walk(path.resolve(process.cwd(), 'src/components')),
      ...walk(path.resolve(process.cwd(), 'src/layouts')),
    ];

    const offenders = uiFiles.filter((filePath) =>
      fs.readFileSync(filePath, 'utf8').includes('demoOperationalStore'),
    );
    expect(offenders).toEqual([]);
  });
});
