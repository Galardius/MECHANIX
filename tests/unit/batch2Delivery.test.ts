import {beforeEach, describe, expect, it} from 'vitest';
import {DEMO_USERS} from '@/services/demoFixtures';
import {demoOperationalStore} from '@/services/demoOperationalStore';
import {mechanixService} from '@/services/demoRepository';
import {addCalendarDaysIso, getTodayIso} from '@shared/domain/clock';

const adminUser = DEMO_USERS.find((u) => u.role === 'admin')!;
const managerUser = DEMO_USERS.find((u) => u.role === 'manager')!;
const techUser = DEMO_USERS.find((u) => u.role === 'technician')!;
const viewerUser = DEMO_USERS.find((u) => u.role === 'viewer')!;

describe('MECHANIX Accelerated MVP Batch 2 — Inspections, Corrective Actions, Knowledge & Contacts', () => {
  beforeEach(() => {
    window.localStorage.clear();
    demoOperationalStore.reset();
  });

  describe('1. Inspection Templates, Versioning & Immutable Historical Snapshots', () => {
    it('enforces Admin RBAC for template CRUD and increments version without mutating signed historical reports', () => {
      const denied = demoOperationalStore.createInspectionTemplate(techUser, {
        title: 'תבנית ללא הרשאה',
        model: 'single_equipment',
        requireNaJustification: true,
        items: [{section: 'כללי', label: 'סעיף בדיקה לדוגמה', isMandatory: true, isCritical: false}],
      });
      expect(denied.ok).toBe(false);

      const created = demoOperationalStore.createInspectionTemplate(adminUser, {
        title: 'תבנית ביקורת תקופתית — מיזוג (דוגמה)',
        model: 'single_equipment',
        equipmentFamily: 'מיזוג אוויר',
        requireNaJustification: true,
        items: [
          {section: 'בדיקה חזותית', label: 'בדיקת מעטפת ומחברים', isMandatory: true, isCritical: false},
          {section: 'בטיחות', label: 'בדיקת מפסק ראשי', isMandatory: true, isCritical: true},
        ],
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      expect(created.data.version).toBe(1);

      const activeEquipment = demoOperationalStore
        .getEquipmentWithOverrides()
        .find((e) => e.status === 'active')!;

      const signed = demoOperationalStore.submitSignedInspection({
        eqId: activeEquipment.eqId,
        eqName: activeEquipment.name,
        locationLabel: `${activeEquipment.location.building} · ${activeEquipment.location.department}`,
        templateId: created.data.templateId,
        inspectionDate: getTodayIso(),
        technicianName: techUser.fullName,
        signatureName: techUser.fullName,
        result: 'passed',
        failedItemsCount: 0,
        generalNotes: 'הערת דוח היסטורית',
        itemsSnapshot: [
          {
            index: 0,
            section: 'בדיקה חזותית',
            label: 'בדיקת מעטפת ומחברים',
            isMandatory: true,
            isCritical: false,
            value: 'pass',
          },
          {
            index: 1,
            section: 'בטיחות',
            label: 'בדיקת מפסק ראשי',
            isMandatory: true,
            isCritical: true,
            value: 'pass',
          },
        ],
      });
      expect(signed.ok).toBe(true);
      if (!signed.ok) return;
      expect(signed.data.templateVersion).toBe(1);
      expect(signed.data.itemsSnapshot).toHaveLength(2);

      // Update template -> increments version to 2
      const updated = demoOperationalStore.updateInspectionTemplate(
        adminUser,
        created.data.templateId,
        {
          title: 'תבנית ביקורת תקופתית — מיזוג מעודכנת (דוגמה)',
          model: 'single_equipment',
          equipmentFamily: 'מיזוג אוויר',
          requireNaJustification: false,
          items: [
            {section: 'בדיקה חדשה', label: 'סעיף חדש במהדורה 2', isMandatory: true, isCritical: false},
          ],
        },
      );
      expect(updated.ok).toBe(true);
      if (!updated.ok) return;
      expect(updated.data.version).toBe(2);

      // Historical signed snapshot MUST remain completely unchanged (version 1, original title & 2 items)
      const persistedSigned = demoOperationalStore
        .getState()
        .signedInspections.find((s) => s.inspectionId === signed.data.inspectionId)!;
      expect(persistedSigned.templateVersion).toBe(1);
      expect(persistedSigned.templateTitle).toBe('תבנית ביקורת תקופתית — מיזוג (דוגמה)');
      expect(persistedSigned.itemsSnapshot).toHaveLength(2);
      expect(persistedSigned.itemsSnapshot?.[0]?.label).toBe('בדיקת מעטפת ומחברים');

      // Archive & restore template
      const archived = demoOperationalStore.setInspectionTemplateArchived(
        adminUser,
        created.data.templateId,
        true,
      );
      expect(archived.ok).toBe(true);
      expect(
        demoOperationalStore
          .getInspectionTemplates({includeArchived: false})
          .some((t) => t.templateId === created.data.templateId),
      ).toBe(false);

      const restored = demoOperationalStore.setInspectionTemplateArchived(
        adminUser,
        created.data.templateId,
        false,
      );
      expect(restored.ok).toBe(true);
      expect(
        demoOperationalStore
          .getInspectionTemplates({includeArchived: false})
          .some((t) => t.templateId === created.data.templateId),
      ).toBe(true);
    });

    it('atomically rejects invalid, archived, or mismatched schedId in recordSignedInspection without partial state mutation', () => {
      const schedules = demoOperationalStore.getMaintenanceSchedules({includeArchived: false});
      expect(schedules.length).toBeGreaterThanOrEqual(2);
      const firstSched = schedules[0]!;
      const otherSched = schedules.find((s) => s.eqId !== firstSched.eqId)!;
      const eq = demoOperationalStore
        .getEquipmentWithOverrides()
        .find((e) => e.eqId === firstSched.eqId)!;

      const beforeActions = demoOperationalStore.getState().correctiveActions.length;
      const beforeAlerts = demoOperationalStore.getState().alerts.length;
      const beforeSigned = demoOperationalStore.getState().signedInspections.length;

      // 1) Non-existent schedId with passed_with_issues -> MUST reject and NOT create CA/alert/signed inspection
      const missingRes = demoOperationalStore.submitSignedInspection({
        eqId: eq.eqId,
        eqName: eq.name,
        locationLabel: eq.location.department,
        templateId: 'demo-tpl-single',
        schedId: 'SCH-DOES-NOT-EXIST',
        inspectionDate: getTodayIso(),
        technicianName: techUser.fullName,
        signatureName: techUser.fullName,
        result: 'passed_with_issues',
        failedItemsCount: 2,
      });
      expect(missingRes.ok).toBe(false);
      expect(demoOperationalStore.getState().correctiveActions.length).toBe(beforeActions);
      expect(demoOperationalStore.getState().alerts.length).toBe(beforeAlerts);
      expect(demoOperationalStore.getState().signedInspections.length).toBe(beforeSigned);

      // 2) Mismatched schedId belonging to another equipment -> MUST throw via recordSignedInspection & leave zero side effects
      expect(() =>
        demoOperationalStore.recordSignedInspection({
          eqId: eq.eqId,
          eqName: eq.name,
          locationLabel: eq.location.department,
          templateId: 'demo-tpl-single',
          schedId: otherSched.schedId,
          inspectionDate: getTodayIso(),
          technicianName: techUser.fullName,
          signatureName: techUser.fullName,
          result: 'passed_with_issues',
          failedItemsCount: 1,
        }),
      ).toThrow();
      expect(demoOperationalStore.getState().correctiveActions.length).toBe(beforeActions);
      expect(demoOperationalStore.getState().alerts.length).toBe(beforeAlerts);
      expect(demoOperationalStore.getState().signedInspections.length).toBe(beforeSigned);

      // 3) Archived schedule -> MUST reject cleanly
      const archRes = demoOperationalStore.setMaintenanceScheduleArchived(
        adminUser,
        firstSched.schedId,
        true,
      );
      expect(archRes.ok).toBe(true);
      const archivedSchedSubmit = demoOperationalStore.submitSignedInspection({
        eqId: eq.eqId,
        eqName: eq.name,
        locationLabel: eq.location.department,
        templateId: 'demo-tpl-single',
        schedId: firstSched.schedId,
        inspectionDate: getTodayIso(),
        technicianName: techUser.fullName,
        signatureName: techUser.fullName,
        result: 'passed_with_issues',
        failedItemsCount: 1,
      });
      expect(archivedSchedSubmit.ok).toBe(false);
      expect(demoOperationalStore.getState().correctiveActions.length).toBe(beforeActions);
      expect(demoOperationalStore.getState().signedInspections.length).toBe(beforeSigned);
    });
  });

  describe('2. Corrective Actions, Resolution Notes, History & Business Rules', () => {
    it('tracks details, resolution notes, history trail, and enforces closure approval & non-closing alerts', () => {
      const activeEq = demoOperationalStore
        .getEquipmentWithOverrides()
        .find((e) => e.status === 'active')!;

      const created = demoOperationalStore.createCorrectiveAction(techUser, {
        eqId: activeEq.eqId,
        title: 'בדיקת תקלה מתועדת (דוגמה)',
        description: 'תיאור ראשוני לבדיקת מחזור חיים',
        severity: 'high',
        dueIso: addCalendarDaysIso(getTodayIso(), -2),
        assigneeName: 'טכנאי ייעודי',
        setEquipmentStatus: 'down',
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      expect(created.data.assigneeName).toBe('טכנאי ייעודי');
      expect(created.data.history?.length).toBe(1);

      // Reading linked alert NEVER closes the corrective action or removes the alert
      if (created.data.linkedAlertId) {
        demoOperationalStore.markAlertRead(created.data.linkedAlertId);
        const stillActiveAlert = demoOperationalStore
          .getState()
          .alerts.find((a) => a.alertId === created.data.linkedAlertId);
        expect(stillActiveAlert).toBeDefined();
        expect(stillActiveAlert?.unread).toBe(false);
      }

      // Edit details + resolution notes appends to history
      const edited = demoOperationalStore.updateCorrectiveAction(techUser, created.data.actionId, {
        title: 'בדיקת תקלה מתועדת — מעודכן',
        description: 'הוחלף רכיב דוגמה ונבדקה אטימות',
        severity: 'medium',
        assigneeName: 'טכנאי מוביל',
        dueIso: getTodayIso(),
        resolutionNotes: 'הטיפול הושלם, ממתין לאישור מנהל.',
      });
      expect(edited.ok).toBe(true);
      if (!edited.ok) return;
      expect(edited.data.resolutionNotes).toContain('ממתין לאישור מנהל');
      expect(edited.data.history?.length).toBe(2);

      // Viewer cannot edit or advance
      const viewerDenied = demoOperationalStore.advanceCorrectiveActionStatus(
        viewerUser,
        created.data.actionId,
        'in_progress',
      );
      expect(viewerDenied.ok).toBe(false);

      // Technician cannot approve closure
      const techClosureDenied = demoOperationalStore.approveCorrectiveActionClosure(
        techUser,
        created.data.actionId,
        'ניסיון סגירה ללא הרשאה',
      );
      expect(techClosureDenied.ok).toBe(false);

      // Manager approves closure -> resolves linked alert, keeps equipment 'down' (never auto-active)
      const closed = demoOperationalStore.approveCorrectiveActionClosure(
        managerUser,
        created.data.actionId,
        'אומת ותוקן בהתאם לדרישות.',
      );
      expect(closed.ok).toBe(true);
      if (!closed.ok) return;
      expect(closed.data.status).toBe('closed');
      expect(closed.data.history?.length).toBe(3);

      const eqAfterClosure = demoOperationalStore
        .getEquipmentWithOverrides()
        .find((e) => e.eqId === activeEq.eqId)!;
      expect(eqAfterClosure.status).toBe('down');

      // Down equipment RTS requires manager/admin (technician rejected)
      expect(
        demoOperationalStore.authorizeReturnToService(techUser, activeEq.eqId, 'בדיקת טכנאי תקינה')
          .ok,
      ).toBe(false);
      expect(
        demoOperationalStore.authorizeReturnToService(
          managerUser,
          activeEq.eqId,
          'אושר להחזרה לשירות לאחר אימות מלא.',
        ).ok,
      ).toBe(true);
    });
  });

  describe('3. Knowledge Base CRUD, Spare Parts & Equipment Links', () => {
    it('supports create, edit, archive, restore, orphan equipment rejection, and global search indexing', async () => {
      const validEq = demoOperationalStore.getEquipmentWithOverrides()[0]!;

      const orphanRejected = demoOperationalStore.addKnowledgeEntry(techUser, {
        kind: 'fault',
        title: 'תקלה עם ציוד לא קיים',
        summary: 'בדיקת שלמות קשרים',
        linkedEquipmentIds: ['EQ-UNKNOWN-999'],
      });
      expect(orphanRejected.ok).toBe(false);

      const added = demoOperationalStore.addKnowledgeEntry(techUser, {
        kind: 'fault',
        title: 'התרעת טמפרטורה חריגה (דוגמה)',
        errorCode: 'ERR-TMP-88',
        equipmentFamily: validEq.family,
        relatedModel: 'DEMO-M88',
        linkedEquipmentIds: [validEq.eqId],
        summary: 'רשומת הדגמה לבדיקת מאגר ידע.',
        symptoms: ['חיווי טמפרטורה מהבהב'],
        possibleCauses: ['חיישן טמפרטורה בלוי'],
        diagnosticSteps: ['בדיקת התנגדות חיישן'],
        resolutionInstructions: ['החלפת חיישן ואימות קריאה'],
        parts: 'חיישן טמפרטורה דוגמה (מק״ט T-880)',
        documentReferences: ['מסמך הדגמה DOC-88'],
      });
      expect(added.ok).toBe(true);
      if (!added.ok) return;
      expect(added.data.parts).toContain('T-880');
      expect(added.data.errorCode).toBe('ERR-TMP-88');

      // Global search finds by error code & spare part
      const searchByError = await mechanixService.searchGlobal('ERR-TMP-88');
      expect(searchByError.knowledge.some((k) => k.docId === added.data.docId)).toBe(true);

      const edited = demoOperationalStore.updateKnowledgeEntry(techUser, added.data.docId, {
        kind: 'fault',
        title: 'התרעת טמפרטורה חריגה — מעודכן',
        errorCode: 'ERR-TMP-88',
        equipmentFamily: validEq.family,
        linkedEquipmentIds: [validEq.eqId],
        summary: 'תקציר מעודכן.',
        parts: 'חיישן טמפרטורה דוגמה (מק״ט T-881)',
      });
      expect(edited.ok).toBe(true);
      if (!edited.ok) return;
      expect(edited.data.parts).toContain('T-881');

      // Only Admin can archive/restore
      expect(
        demoOperationalStore.setKnowledgeEntryArchived(techUser, added.data.docId, true).ok,
      ).toBe(false);
      expect(
        demoOperationalStore.setKnowledgeEntryArchived(adminUser, added.data.docId, true).ok,
      ).toBe(true);
      expect(
        demoOperationalStore
          .getKnowledgeEntries({includeArchived: false})
          .some((k) => k.docId === added.data.docId),
      ).toBe(false);
      expect(
        demoOperationalStore.setKnowledgeEntryArchived(adminUser, added.data.docId, false).ok,
      ).toBe(true);
    });
  });

  describe('4. Contacts, Service Providers & Vendor Certificates', () => {
    it('supports Admin CRUD, service_provider kind, vendor-name sync to certificates, and explicit verification', async () => {
      const validEq = demoOperationalStore.getEquipmentWithOverrides()[0]!;

      // Non-admin blocked from creating contact
      expect(
        demoOperationalStore.createContact(techUser, {
          name: 'טכנאי חוץ',
          roleTitle: 'שירות',
          departmentOrVendor: 'ספק הדגמה',
          kind: 'service_provider',
          phone: '08-6111111',
        }).ok,
      ).toBe(false);

      // Invalid agreement range blocked
      expect(
        demoOperationalStore.createContact(adminUser, {
          name: 'מוקד שירות',
          roleTitle: 'שירות',
          departmentOrVendor: 'ספק הדגמה א׳',
          kind: 'service_provider',
          phone: '08-6111112',
          serviceAgreementStartIso: '2026-08-01',
          serviceAgreementEndIso: '2026-01-01',
        }).ok,
      ).toBe(false);

      const created = demoOperationalStore.createContact(adminUser, {
        name: 'מוקד שירות מעליות (דוגמה)',
        roleTitle: 'נותן שירות אחזקה',
        departmentOrVendor: 'מעליות הדגמה בע״מ',
        kind: 'service_provider',
        phone: '08-6222222',
        email: 'service@demo-lifts.local',
        linkedEquipmentIds: [validEq.eqId],
        serviceAgreementStartIso: '2026-01-01',
        serviceAgreementEndIso: '2026-12-31',
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      // Link a new certificate -> MUST start pending_verification
      const cert = demoOperationalStore.addVendorCertificate(techUser, {
        vendorName: created.data.departmentOrVendor,
        contactId: created.data.contactId,
        linkedEquipmentIds: [validEq.eqId],
        certificateType: 'אישור שירות שנתי (דוגמה)',
        certificateNumber: 'VND-2026-9901',
        issuedIso: getTodayIso(),
        expiresIso: addCalendarDaysIso(getTodayIso(), 180),
      });
      expect(cert.ok).toBe(true);
      if (!cert.ok) return;
      expect(cert.data.verificationStatus).toBe('pending_verification');

      // Updating contact vendor name synchronizes linked certificate vendorName
      const updatedContact = demoOperationalStore.updateContact(
        adminUser,
        created.data.contactId,
        {
          name: created.data.name,
          roleTitle: created.data.roleTitle,
          departmentOrVendor: 'מעליות הדגמה משודרג בע״מ',
          kind: 'service_provider',
          phone: created.data.phone,
          email: created.data.email,
          linkedEquipmentIds: [validEq.eqId],
        },
      );
      expect(updatedContact.ok).toBe(true);
      const syncedCert = demoOperationalStore
        .getVendorCertificates({includeArchived: true})
        .items.find((c) => c.certId === cert.data.certId)!;
      expect(syncedCert.vendorName).toBe('מעליות הדגמה משודרג בע״מ');

      // Global search finds contact by email
      const searchResult = await mechanixService.searchGlobal('service@demo-lifts.local');
      expect(searchResult.contacts.some((c) => c.contactId === created.data.contactId)).toBe(true);

      // Verify certificate requires manager/admin
      expect(demoOperationalStore.verifyVendorCertificate(techUser, cert.data.certId).ok).toBe(
        false,
      );
      expect(demoOperationalStore.verifyVendorCertificate(managerUser, cert.data.certId).ok).toBe(
        true,
      );

      // Alert window default is 45 and clamps within 1..365
      expect(demoOperationalStore.getVendorCertificates().alertWindowDays).toBe(45);
      expect(demoOperationalStore.setCertificateAlertDays(0)).toBe(1);
      expect(demoOperationalStore.setCertificateAlertDays(999)).toBe(365);
      expect(demoOperationalStore.setCertificateAlertDays(45)).toBe(45);
    });
  });

  describe('5. Backward Compatibility with Batch 1 localStorage Persistence', () => {
    it('safely migrates a Batch 1 persisted state missing inspectionTemplates and contacts without data loss', () => {
      // Simulate Batch 1 persisted payload lacking Batch 2 keys
      const baseline = demoOperationalStore.getState();
      const batch1Payload = {
        equipment: baseline.equipment,
        locations: baseline.locations,
        categories: baseline.categories,
        maintenanceSchedules: baseline.maintenanceSchedules,
        equipmentStatusOverrides: baseline.equipmentStatusOverrides,
        correctiveActions: baseline.correctiveActions,
        returnToServiceLog: baseline.returnToServiceLog,
        alerts: baseline.alerts,
        signedInspections: baseline.signedInspections,
        knowledgeEntries: baseline.knowledgeEntries,
        vendorCertificates: baseline.vendorCertificates,
        certificateAlertDays: 60,
      };
      window.localStorage.setItem('mechanix_2_demo_ops_v1', JSON.stringify(batch1Payload));

      const migrated = demoOperationalStore.getState();
      expect(migrated.certificateAlertDays).toBe(60);
      expect(migrated.equipment.length).toBe(baseline.equipment.length);
      expect(migrated.inspectionTemplates.length).toBeGreaterThanOrEqual(2);
      expect(migrated.contacts.length).toBeGreaterThanOrEqual(3);
    });
  });
});
