import {afterEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '@shared/domain/clock';
import {
  computeNextDueIso,
  projectScheduleDatesForMonth,
  projectScheduleDatesForYear,
  projectScheduleMonthsForYear,
} from '@shared/domain/maintenanceSchedule';
import {
  DEFAULT_CERTIFICATE_ALERT_DAYS,
  canVerifyVendorCertificate,
  clampCertificateAlertDays,
  evaluateVendorCertificate,
} from '@shared/domain/vendorCertificates';
import {DEMO_USERS, buildDemoMaintenanceSchedules} from '@/services/demoFixtures';
import {DEMO_OPS_STORAGE_KEY, demoOperationalStore} from '@/services/demoOperationalStore';

const techUser = DEMO_USERS.find((u) => u.role === 'technician')!;
const managerUser = DEMO_USERS.find((u) => u.role === 'manager')!;
const viewerUser = DEMO_USERS.find((u) => u.role === 'viewer')!;

afterEach(() => {
  setClockProvider(null);
  window.localStorage.clear();
});

describe('Maintenance scheduling rules (calendar math & fixed vs floating)', () => {
  it('advances fixed_calendar from the anchor date so late completion never shifts the anchor', () => {
    const next = computeNextDueIso('quarterly', 'fixed_calendar', '2026-01-31', '2026-02-15');
    expect(next).toBe('2026-04-30');
  });

  it('advances floating schedule from the actual completion date using true calendar months', () => {
    const next = computeNextDueIso('monthly', 'floating', '2026-01-15', '2026-01-31');
    expect(next).toBe('2026-02-28');
  });

  it('projects exact annual months for quarterly and monthly schedules', () => {
    const quarterlyMonths = projectScheduleMonthsForYear(
      {frequency: 'quarterly', anchorIso: '2026-02-10', nextDueIso: '2026-02-10'},
      2026,
    );
    expect(quarterlyMonths).toEqual([1, 4, 7, 10]);

    const monthlyMonths = projectScheduleMonthsForYear(
      {frequency: 'monthly', anchorIso: '2026-03-05', nextDueIso: '2026-03-05'},
      2026,
    );
    expect(monthlyMonths).toHaveLength(12);
  });

  it('anchors demo seed schedules on their planned next due date so calendar occurrences spread across days', () => {
    setClockProvider(() => new Date('2026-12-14T10:00:00.000Z'));
    const schedules = buildDemoMaintenanceSchedules();
    expect(schedules.length).toBeGreaterThan(0);

    // Seed anchor must sit on the fixed-calendar cadence (the planned date),
    // not on the seeding day, otherwise every occurrence clusters on "today".
    for (const schedule of schedules) {
      expect(schedule.anchorIso).toBe(schedule.nextDueIso);
      expect(
        projectScheduleDatesForYear(schedule, Number(schedule.nextDueIso.slice(0, 4))),
      ).toContain(schedule.nextDueIso);
    }

    const decemberDays = new Set<string>();
    let onSeedDay = 0;
    for (const schedule of schedules) {
      for (const iso of projectScheduleDatesForMonth(schedule, 2026, 11)) {
        decemberDays.add(iso);
        if (iso === '2026-12-14') onSeedDay += 1;
      }
    }
    expect(decemberDays.size).toBeGreaterThan(1);
    expect(onSeedDay).toBeLessThan(schedules.length);
  });
});

describe('Vendor certificate rules (45-day default window, 1-365 range, explicit verification)', () => {
  it('defaults to 45 days and clamps alert window to 1..365', () => {
    expect(DEFAULT_CERTIFICATE_ALERT_DAYS).toBe(45);
    expect(clampCertificateAlertDays(0)).toBe(1);
    expect(clampCertificateAlertDays(999)).toBe(365);
    expect(clampCertificateAlertDays(60)).toBe(60);
  });

  it('never marks unverified certificates as verified and flags expiring certificates within 45 days', () => {
    const today = '2026-06-01';
    expect(
      evaluateVendorCertificate(
        {expiresIso: '2026-12-31', verificationStatus: 'pending_verification'},
        45,
        today,
      ).status,
    ).toBe('pending_verification');

    expect(
      evaluateVendorCertificate(
        {expiresIso: '2026-07-10', verificationStatus: 'verified'},
        45,
        today,
      ).status,
    ).toBe('expiring_soon');

    expect(
      evaluateVendorCertificate(
        {expiresIso: '2026-05-20', verificationStatus: 'verified'},
        45,
        today,
      ).status,
    ).toBe('expired');

    expect(canVerifyVendorCertificate('technician')).toBe(false);
    expect(canVerifyVendorCertificate('manager')).toBe(true);
    expect(canVerifyVendorCertificate('admin')).toBe(true);
  });
});

describe('Isolated Demo operational store RBAC & domain separation', () => {
  it('enforces RBAC on corrective action closure and Return to Service without touching UI prefs', () => {
    window.localStorage.setItem('mechanix_2_ui_prefs_v1', '{"sentinel":true}');

    // Barzilai seed has no pre-opened corrective actions and all equipment is
    // active, so set up the down/maintenance states through the store itself.
    const downEqId = 'BZ-EQ-002';
    const maintenanceEqId = 'BZ-EQ-004';

    // Viewer cannot create corrective actions
    const viewerCreate = demoOperationalStore.createCorrectiveAction(viewerUser, {
      eqId: downEqId,
      title: 'בדיקת צופה',
      description: 'ניסיון לא מורשה',
      severity: 'low',
      dueIso: '2026-12-30',
    });
    expect(viewerCreate.ok).toBe(false);

    // Technician opens a corrective action and marks the equipment down
    const created = demoOperationalStore.createCorrectiveAction(techUser, {
      eqId: downEqId,
      title: 'לחץ נמוך באוטוקלב חדר ניתוח',
      description: 'נדרש טיפול ואישור סגירה מורשה',
      severity: 'high',
      dueIso: '2026-12-30',
      setEquipmentStatus: 'down',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const actionId = created.data.actionId;
    expect(
      demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === downEqId)?.status,
    ).toBe('down');

    // Technician cannot approve closure or return 'down' equipment to service
    const techClosure = demoOperationalStore.approveCorrectiveActionClosure(
      techUser,
      actionId,
      'טכנאי מנסה לסגור',
    );
    expect(techClosure.ok).toBe(false);

    const techDownRts = demoOperationalStore.authorizeReturnToService(
      techUser,
      downEqId,
      'טכנאי מנסה להחזיר מושבת',
    );
    expect(techDownRts.ok).toBe(false);

    // Technician CAN return 'maintenance' equipment to service with rationale
    const maintenanceAction = demoOperationalStore.createCorrectiveAction(techUser, {
      eqId: maintenanceEqId,
      title: 'טיפול שוטף במכונות שטיפה',
      description: 'הציוד הועבר לתחזוקה',
      severity: 'medium',
      dueIso: '2026-12-30',
      setEquipmentStatus: 'maintenance',
    });
    expect(maintenanceAction.ok).toBe(true);
    const techMaintRts = demoOperationalStore.authorizeReturnToService(
      techUser,
      maintenanceEqId,
      'בדיקת תקינות לאחר תחזוקה הושלמה בהצלחה',
    );
    expect(techMaintRts.ok).toBe(true);
    expect(
      demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === maintenanceEqId)
        ?.status,
    ).toBe('active');

    // Manager approves closure -> closes action & resolves alert, NEVER auto-returns down equipment to active
    const mgrClosure = demoOperationalStore.approveCorrectiveActionClosure(
      managerUser,
      actionId,
      'אושרה סגירת הפעולה לאחר בדיקה',
    );
    expect(mgrClosure.ok).toBe(true);
    expect(
      demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === downEqId)?.status,
    ).toBe('down');

    // Manager explicitly authorizes Return to Service for 'down' equipment
    const mgrDownRts = demoOperationalStore.authorizeReturnToService(
      managerUser,
      downEqId,
      'אומת לחץ תקין ואושרה החזרה מלאה לשירות',
    );
    expect(mgrDownRts.ok).toBe(true);
    expect(
      demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === downEqId)?.status,
    ).toBe('active');

    // Isolated storage check
    expect(window.localStorage.getItem(DEMO_OPS_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem('mechanix_2_ui_prefs_v1')).toBe('{"sentinel":true}');
  });

  it('creates a linked corrective action and active alert when signing passed_with_issues without changing equipment status', () => {
    // Put the equipment in 'down' first so we can prove signing does not change it
    const setup = demoOperationalStore.createCorrectiveAction(techUser, {
      eqId: 'BZ-EQ-002',
      title: 'השבתה לפני ביקורת',
      description: 'הציוד מושבת עד לטיפול',
      severity: 'high',
      dueIso: '2026-12-30',
      setEquipmentStatus: 'down',
    });
    expect(setup.ok).toBe(true);

    const beforeCount = demoOperationalStore.getState().correctiveActions.length;
    const entry = demoOperationalStore.recordSignedInspection({
      eqId: 'BZ-EQ-002',
      eqName: 'אוטוקלב חדר ניתוח (85 ליטר) — חדר ניתוח',
      locationLabel: 'מבנה כירורגי · חדר ניתוח',
      templateId: 'TPL-AUTOCLAVE-Q',
      inspectionDate: '2026-12-27',
      technicianName: techUser.fullName,
      signatureName: techUser.fullName,
      result: 'passed_with_issues',
      failedItemsCount: 1,
    });

    expect(entry.correctiveActionId).toBeDefined();
    expect(demoOperationalStore.getState().correctiveActions.length).toBe(beforeCount + 1);
    expect(
      demoOperationalStore
        .getState()
        .alerts.some((a) => a.eqId === 'BZ-EQ-002' && a.detail.includes(entry.correctiveActionId!)),
    ).toBe(true);
    // Equipment status MUST remain unchanged ('down')
    expect(
      demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === 'BZ-EQ-002')?.status,
    ).toBe('down');

    // New vendor certificate starts pending_verification and requires manager/admin to verify
    const addedCert = demoOperationalStore.addVendorCertificate(techUser, {
      vendorName: 'ספק בדיקה',
      certificateType: 'אישור שנתי',
      certificateNumber: 'TEST-999',
      issuedIso: '2026-12-01',
      expiresIso: '2027-12-01',
    });
    expect(addedCert.ok).toBe(true);
    if (addedCert.ok) {
      expect(addedCert.data.verificationStatus).toBe('pending_verification');
      expect(demoOperationalStore.verifyVendorCertificate(techUser, addedCert.data.certId).ok).toBe(
        false,
      );
      const verified = demoOperationalStore.verifyVendorCertificate(
        managerUser,
        addedCert.data.certId,
      );
      expect(verified.ok).toBe(true);
      if (verified.ok) {
        expect(verified.data.verificationStatus).toBe('verified');
      }
    }
  });
});
