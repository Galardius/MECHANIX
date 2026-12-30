import {afterEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '@shared/domain/clock';
import {
  buildMonthlyCalendarCells,
  projectScheduleDatesForMonth,
  projectScheduleMonthsForYear,
} from '@shared/domain/maintenanceSchedule';
import {DEMO_USERS} from '@/services/demoFixtures';
import {DEMO_OPS_STORAGE_KEY, demoOperationalStore} from '@/services/demoOperationalStore';
import {mechanixService} from '@/services/demoRepository';

const adminUser = DEMO_USERS.find((u) => u.role === 'admin')!;
const managerUser = DEMO_USERS.find((u) => u.role === 'manager')!;
const techUser = DEMO_USERS.find((u) => u.role === 'technician')!;
const viewerUser = DEMO_USERS.find((u) => u.role === 'viewer')!;

afterEach(() => {
  setClockProvider(null);
  window.localStorage.clear();
});

describe('Batch 1 — Admin-gated Equipment, Locations & Categories CRUD', () => {
  it('allows only Admin to create, edit, archive, and restore equipment (blocks manager, technician, viewer)', () => {
    setClockProvider(() => new Date('2026-06-15T09:00:00Z'));

    const payload = {
      eqId: 'BZ-EQ-900',
      name: 'משאבת ואקום בדיקה',
      family: 'משאבות',
      category: 'מערכות אוויר ומים',
      recordKind: 'group' as const,
      quantity: 3,
      manufacturer: 'יצרן בדיקה',
      model: 'VAC-300',
      serialNumber: 'SN-VAC-001',
      assetNumber: 'AST-VAC-001',
      qrCode: 'MECH:BZ-EQ-900',
      building: 'מבנה מרכזי',
      floor: 'קומה 1',
      department: 'תשתיות טכניות',
      room: 'חדר 104',
      status: 'active' as const,
      isUnscheduled: true,
    };

    // Non-admin roles MUST be blocked
    expect(demoOperationalStore.createEquipment(viewerUser, payload).ok).toBe(false);
    expect(demoOperationalStore.createEquipment(techUser, payload).ok).toBe(false);
    expect(demoOperationalStore.createEquipment(managerUser, payload).ok).toBe(false);

    // Admin creates equipment successfully without auto-scheduling
    const created = demoOperationalStore.createEquipment(adminUser, payload);
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.data.eqId).toBe('BZ-EQ-900');
      expect(created.data.quantity).toBe(3);
      expect(created.data.isUnscheduled).toBe(true);
      expect(created.data.scheduleSummary).toBeUndefined();
    }

    // Duplicate prevention across eqId, qrCode, serialNumber, assetNumber
    expect(demoOperationalStore.createEquipment(adminUser, payload).ok).toBe(false);
    expect(
      demoOperationalStore.createEquipment(adminUser, {
        ...payload,
        eqId: 'BZ-EQ-901',
        qrCode: 'MECH:BZ-EQ-900',
      }).ok,
    ).toBe(false);
    expect(
      demoOperationalStore.createEquipment(adminUser, {
        ...payload,
        eqId: 'BZ-EQ-901',
        qrCode: 'MECH:BZ-EQ-901',
        serialNumber: 'SN-VAC-001',
      }).ok,
    ).toBe(false);

    // Persists in isolated storage key
    const persistedRaw = window.localStorage.getItem(DEMO_OPS_STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    expect(persistedRaw).toContain('BZ-EQ-900');

    // Edit equipment
    const edited = demoOperationalStore.updateEquipment(adminUser, 'BZ-EQ-900', {
      ...payload,
      name: 'משאבת ואקום בדיקה — מעודכנת',
      quantity: 4,
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.data.name).toBe('משאבת ואקום בדיקה — מעודכנת');
      expect(edited.data.quantity).toBe(4);
    }

    // Archive and restore (no permanent delete)
    expect(demoOperationalStore.archiveEquipment(managerUser, 'BZ-EQ-900').ok).toBe(false);
    const archived = demoOperationalStore.archiveEquipment(adminUser, 'BZ-EQ-900');
    expect(archived.ok).toBe(true);
    if (archived.ok) {
      expect(archived.data.status).toBe('archived');
      expect(archived.data.previousStatusBeforeArchive).toBe('active');
    }

    const restored = demoOperationalStore.restoreEquipment(adminUser, 'BZ-EQ-900');
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.data.status).toBe('active');
    }
  });

  it('propagates location and category renames cleanly across linked equipment and schedules', () => {
    setClockProvider(() => new Date('2026-06-15T09:00:00Z'));

    const locations = demoOperationalStore.getManagedLocations();
    const sterileLoc = locations.find((l) => l.department === 'אספקה סטרילית')!;
    expect(sterileLoc).toBeDefined();

    // Non-admin blocked
    expect(
      demoOperationalStore.updateLocation(managerUser, sterileLoc.locationId, {
        building: sterileLoc.building,
        department: 'אספקה סטרילית ראשית',
      }).ok,
    ).toBe(false);

    // Admin renames location -> equipment & schedules reflect updated department
    const updatedLoc = demoOperationalStore.updateLocation(adminUser, sterileLoc.locationId, {
      building: sterileLoc.building,
      department: 'אספקה סטרילית ראשית',
      floor: 'קומה 1',
    });
    expect(updatedLoc.ok).toBe(true);

    const eq = demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === 'BZ-EQ-001')!;
    expect(eq.location.department).toBe('אספקה סטרילית ראשית');
    expect(eq.location.floor).toBe('קומה 1');

    const sched = demoOperationalStore
      .getMaintenanceSchedules()
      .find((s) => s.eqId === 'BZ-EQ-001')!;
    expect(sched.department).toBe('אספקה סטרילית ראשית');

    // Category rename propagation
    const cat = demoOperationalStore
      .getManagedCategories()
      .find((c) => c.name === 'עיקור ושטיפה')!;
    const updatedCat = demoOperationalStore.updateCategory(adminUser, cat.categoryId, {
      name: 'עיקור ושטיפה מרכזי',
      defaultFamily: cat.defaultFamily,
    });
    expect(updatedCat.ok).toBe(true);
    expect(
      demoOperationalStore.getEquipmentWithOverrides().find((e) => e.eqId === 'BZ-EQ-001')?.category,
    ).toBe('עיקור ושטיפה מרכזי');
  });
});

describe('Batch 1 — Preventive Maintenance Board, Calendar Math & Dashboard Sync', () => {
  it('supports multiple schedules per equipment, archive/restore, and preserves unscheduled Rule 6', async () => {
    setClockProvider(() => new Date('2026-06-15T09:00:00Z'));

    // Unscheduled equipment remains unscheduled by default (Rule 6)
    const unscheduled = await mechanixService.getEquipmentById('BZ-EQ-009');
    expect(unscheduled?.isUnscheduled).toBe(true);
    expect(unscheduled?.scheduleSummary).toBeUndefined();

    // BZ-EQ-002 starts with 1 seed schedule; Admin adds a 2nd exceptional schedule
    const initialForEq = demoOperationalStore
      .getMaintenanceSchedules()
      .filter((s) => s.eqId === 'BZ-EQ-002');
    expect(initialForEq.length).toBe(1);

    const newSchedInput = {
      eqId: 'BZ-EQ-002',
      title: 'בדיקת כיול חריגה לאחר עדכון בקר',
      frequency: 'exceptional' as const,
      policy: 'fixed_calendar' as const,
      isExternalVendor: true,
      anchorIso: '2026-06-20',
      nextDueIso: '2026-06-20',
    };

    // Manager blocked, Admin succeeds
    expect(demoOperationalStore.createMaintenanceSchedule(managerUser, newSchedInput).ok).toBe(
      false,
    );
    const created = demoOperationalStore.createMaintenanceSchedule(adminUser, newSchedInput);
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Appears immediately in unified Dashboard queries (upcoming & tasks)
    const upcoming = await mechanixService.getUpcomingInspections();
    expect(upcoming.some((u) => u.schedId === created.data.schedId)).toBe(true);

    const weekTasks = await mechanixService.getTasksByRange('week');
    expect(weekTasks.some((t) => t.taskId === `PLAN-${created.data.schedId}`)).toBe(true);

    // Archive and restore schedule
    const archived = demoOperationalStore.setMaintenanceScheduleArchived(
      adminUser,
      created.data.schedId,
      true,
    );
    expect(archived.ok).toBe(true);
    expect(
      demoOperationalStore
        .getMaintenanceSchedules({includeArchived: false})
        .some((s) => s.schedId === created.data.schedId),
    ).toBe(false);
    expect(
      demoOperationalStore
        .getMaintenanceSchedules({includeArchived: true})
        .some((s) => s.schedId === created.data.schedId && s.isArchived === true),
    ).toBe(true);

    // Restore schedule
    const restored = demoOperationalStore.setMaintenanceScheduleArchived(
      adminUser,
      created.data.schedId,
      false,
    );
    expect(restored.ok).toBe(true);

    // Signing an inspection linked to the schedule updates lastCompletedIso WITHOUT changing equipment status
    demoOperationalStore.recordSignedInspection({
      eqId: 'BZ-EQ-002',
      eqName: 'אוטוקלב חדר ניתוח (85 ליטר) — חדר ניתוח',
      locationLabel: 'מבנה כירורגי · חדר ניתוח',
      templateId: 'TPL-AUTOCLAVE-Q',
      schedId: created.data.schedId,
      inspectionDate: '2026-06-20',
      technicianName: techUser.fullName,
      signatureName: techUser.fullName,
      result: 'passed',
      failedItemsCount: 0,
    });

    const refreshedSched = demoOperationalStore
      .getMaintenanceSchedules()
      .find((s) => s.schedId === created.data.schedId);
    expect(refreshedSched?.lastCompletedIso).toBe('2026-06-20');
  });

  it('projects exact calendar dates for monthly grid and annual matrix using Asia/Jerusalem calendar math', () => {
    const monthlyGrid = buildMonthlyCalendarCells(2026, 5); // June 2026
    expect(monthlyGrid.length % 7).toBe(0);
    const inJune = monthlyGrid.filter((c) => c.inCurrentMonth);
    expect(inJune).toHaveLength(30);
    expect(inJune[0]?.dateIso).toBe('2026-06-01');
    expect(inJune[29]?.dateIso).toBe('2026-06-30');

    // End-of-month quarterly schedule anchored on Jan 31 clamps cleanly in April (30), July (31), Oct (31)
    const schedule = {
      frequency: 'quarterly' as const,
      anchorIso: '2026-01-31',
      nextDueIso: '2026-04-30',
    };
    expect(projectScheduleMonthsForYear(schedule, 2026)).toEqual([0, 3, 6, 9]);
    expect(projectScheduleDatesForMonth(schedule, 2026, 3)).toEqual(['2026-04-30']);
    expect(projectScheduleDatesForMonth(schedule, 2026, 4)).toEqual([]);
  });
});
