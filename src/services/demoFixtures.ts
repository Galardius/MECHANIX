import {ANNUAL_QUARTER_PLANS} from '@shared/constants/annualSchedule';
import {
  DEPARTMENT_BEDS_RECORDS,
  EQUIPMENT_MAPPING_RECORDS,
  EQUIPMENT_SERIAL_RECORDS,
  type EquipmentMappingRecord,
} from '@shared/constants/equipmentMapping';
import {
  MAINTENANCE_SPECS,
  MAINTENANCE_SPEC_FREQUENCY_LABELS,
  type MaintenanceSpecFrequency,
  type MaintenanceSpecGroup,
} from '@shared/constants/maintenanceSpecs';
import {PRINTABLE_INSPECTION_FORMS} from '@shared/constants/printableForms';
import {addCalendarDaysIso, addCalendarMonthsIso, getTodayIso} from '@shared/domain/clock';
import type {
  ContactPreview,
  CorrectiveActionRecord,
  DemoUser,
  EquipmentRecord,
  InspectionTemplate,
  InspectionTemplateItem,
  KnowledgeEntry,
  KnowledgePreview,
  MaintenanceFrequency,
  MaintenanceScheduleRecord,
  OperationalAlert,
  OperationalTask,
  TechnicalDocumentRecord,
  UpcomingInspectionPreview,
  VendorCertificateRecord,
} from '@shared/types/domain';

function cleanOpt(value?: string | null): string | undefined {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function inferBuilding(location: string): string {
  const loc = location.trim();
  if (loc.includes('מבנה כירורגי')) return 'מבנה כירורגי';
  if (loc.includes('בניין אשפוז')) return 'בניין אשפוז';
  if (loc.includes('מבנה 400')) return 'מבנה 400';
  if (loc.includes('מרפאות חוץ') || loc.includes('מרפאת שיניים')) return 'מרפאות חוץ';
  if (loc.includes('מרכז שיקום') || loc.includes('בריכת השיקום') || loc === 'שיקום') {
    return 'מרכז שיקום';
  }
  if (loc.includes('מטבח')) return 'מטבח מרכזי';
  if (loc.includes('חדר ניתוח') || loc.includes('התאוששות')) return 'מבנה כירורגי';
  if (loc.includes('אספקה סטרילית')) return 'מבנה כירורגי';
  if (loc.includes('ביה״ס לאחיות')) return 'ביה״ס לאחיות';
  if (loc.includes('פסיכיאטריה')) return 'מתחם פסיכיאטריה';
  if (loc.includes('גריאטריה')) return 'גריאטריה';
  if (loc.includes('פגייה')) return 'מבנה נשים ויולדות';
  if (loc.includes('נשים') || loc.includes('יולדות') || loc.includes('חדר לידה')) {
    return 'מבנה נשים ויולדות';
  }
  return 'מרכז רפואי ברזילי';
}

function inferFloor(location: string): string | undefined {
  const floorMatch = location.match(/קומה\s*([-\d]+|תחתונה)/);
  return floorMatch ? floorMatch[0] : undefined;
}

function extractSerials(notes: string): string | undefined {
  const multi = notes.match(/סידוריים(?:\s+Tuttnauer)?:\s*([^;]+)/);
  if (multi?.[1]) return cleanOpt(multi[1]);
  const single = notes.match(/סידורי:\s*([^;]+)/);
  if (single?.[1]) return cleanOpt(single[1]);
  return undefined;
}

function extractBarcode(notes: string): string | undefined {
  const match = notes.match(/ברקוד:\s*([A-Za-z0-9-]+)/);
  return match?.[1] ? cleanOpt(match[1]) : undefined;
}

function extractModel(notes: string): string | undefined {
  const match = notes.match(/דגם\s+([^|;]+)/);
  return match?.[1] ? cleanOpt(match[1]) : undefined;
}

function matchSpecGroup(row: EquipmentMappingRecord): MaintenanceSpecGroup | undefined {
  const hay = `${row.group} ${row.desc}`;
  if (hay.includes('אוטוקלב')) return MAINTENANCE_SPECS.find((g) => g.id === 'autoclaves');
  if (hay.includes('מכונות שטיפה') || hay.includes('Miele')) {
    return MAINTENANCE_SPECS.find((g) => g.id === 'miele-washers');
  }
  if (hay.includes('אולטרסוניק')) return MAINTENANCE_SPECS.find((g) => g.id === 'ultrasonic');
  if (hay.includes('ארונות ייבוש')) return MAINTENANCE_SPECS.find((g) => g.id === 'drying-cabinets');
  if (hay.includes('שוטפי סירים') || hay.includes('שוטף סירים')) {
    return MAINTENANCE_SPECS.find((g) => g.id === 'bedpan-washers');
  }
  if (hay.includes('משאבות מים חמים') || hay.includes('משאבת')) {
    return MAINTENANCE_SPECS.find((g) => g.id === 'hot-water-pumps');
  }
  if (hay.includes('מדחס')) return MAINTENANCE_SPECS.find((g) => g.id === 'air-compressors');
  if (hay.includes('טרמינל')) return MAINTENANCE_SPECS.find((g) => g.id === 'food-terminals');
  if (hay.includes('עגלות')) return MAINTENANCE_SPECS.find((g) => g.id === 'heating-carts');
  if (hay.includes('מנוף') || hay.includes('מנופים')) {
    return MAINTENANCE_SPECS.find((g) => g.id === 'patient-hoists');
  }
  if (hay.includes('מעלית') || hay.includes('מעליות') || hay.includes('מעלון')) {
    return MAINTENANCE_SPECS.find((g) => g.id === 'elevators');
  }
  if (
    row.domain === 'מטבח ומעלונים' &&
    (hay.includes('סירי קיטור') ||
      hay.includes('תנור') ||
      hay.includes('מדיח') ||
      hay.includes('מיקסר') ||
      hay.includes('ירקות'))
  ) {
    return MAINTENANCE_SPECS.find((g) => g.id === 'central-kitchen');
  }
  return undefined;
}

function mapSpecFreqToMaintenanceFreq(freq: MaintenanceSpecFrequency): MaintenanceFrequency {
  if (freq === 'monthly') return 'monthly';
  if (freq === 'quarterly') return 'quarterly';
  return 'annual';
}

function getNextScheduledInfo(
  groupId: string,
  todayIso: string,
): {
  readonly frequency: MaintenanceFrequency;
  readonly isExternalVendor: boolean;
  readonly nextDueIso: string;
  readonly weekNote?: string;
} | null {
  const year = Number(todayIso.slice(0, 4));
  const currentMonth = Number(todayIso.slice(5, 7)) - 1; // 0..11
  const currentDay = Number(todayIso.slice(8, 10));

  interface Candidate {
    readonly iso: string;
    readonly freq: MaintenanceSpecFrequency;
    readonly label: string;
  }
  const candidates: Candidate[] = [];

  for (const quarter of ANNUAL_QUARTER_PLANS) {
    const row = quarter.rows.find((r) => r.groupId === groupId);
    if (!row) continue;
    row.months.forEach((items, localIdx) => {
      const monthIdx = quarter.monthIndices[localIdx];
      items.forEach((item) => {
        const weekMatch = item.label.match(/שבוע\s*(\d)/);
        const weekNum = weekMatch ? Number(weekMatch[1]) : 1;
        const targetDay = Math.min(28, (weekNum - 1) * 7 + 1);
        const targetYear =
          monthIdx < currentMonth || (monthIdx === currentMonth && targetDay < currentDay)
            ? year + 1
            : year;
        const iso = `${targetYear}-${String(monthIdx + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
        candidates.push({iso, freq: item.frequency, label: item.label});
      });
    });
  }

  if (candidates.length === 0) {
    const spec = MAINTENANCE_SPECS.find((s) => s.id === groupId);
    if (!spec || spec.duties.length === 0) return null;
    const primary = spec.duties[0];
    const mappedFreq = mapSpecFreqToMaintenanceFreq(primary.frequency);
    const nextDueIso =
      mappedFreq === 'monthly'
        ? addCalendarMonthsIso(todayIso, 1)
        : mappedFreq === 'quarterly'
          ? addCalendarMonthsIso(todayIso, 3)
          : addCalendarDaysIso(todayIso, 30);
    return {
      frequency: mappedFreq,
      isExternalVendor: primary.frequency === 'external',
      nextDueIso,
    };
  }

  candidates.sort((a, b) => a.iso.localeCompare(b.iso));
  const next = candidates[0];
  return {
    frequency: mapSpecFreqToMaintenanceFreq(next.freq),
    isExternalVendor: next.freq === 'external',
    nextDueIso: next.iso,
    weekNote: next.label,
  };
}

function buildEquipmentId(num: number): string {
  return `BZ-EQ-${String(num).padStart(3, '0')}`;
}

function buildBedEquipmentId(num: number): string {
  return `BZ-BED-${String(num).padStart(2, '0')}`;
}

export const DEMO_USERS: readonly DemoUser[] = [
  {
    userId: 'demo-tech-1',
    fullName: 'טכנאי אלקטרו־מכניקה',
    username: 'technician',
    role: 'technician',
    unit: 'יחידת אלקטרו־מכניקה',
    email: '',
    phone: '',
    isDemoAccount: false,
  },
  {
    userId: 'demo-manager-1',
    fullName: 'מנהל תחום',
    username: 'manager',
    role: 'manager',
    unit: 'יחידת אלקטרו־מכניקה',
    email: '',
    phone: '',
    isDemoAccount: false,
  },
  {
    userId: 'demo-admin-1',
    fullName: 'מנהל מערכת',
    username: 'admin',
    role: 'admin',
    unit: 'יחידת אלקטרו־מכניקה',
    email: '',
    phone: '',
    isDemoAccount: false,
  },
  {
    userId: 'demo-viewer-1',
    fullName: 'צופה',
    username: 'viewer',
    role: 'viewer',
    unit: 'יחידת אלקטרו־מכניקה',
    email: '',
    phone: '',
    isDemoAccount: false,
  },
];

export function buildDemoEquipment(): readonly EquipmentRecord[] {
  const today = getTodayIso();
  const mapped: EquipmentRecord[] = EQUIPMENT_MAPPING_RECORDS.map((row) => {
    const eqId = buildEquipmentId(row.num);
    const specGroup = matchSpecGroup(row);
    const scheduleInfo = specGroup ? getNextScheduledInfo(specGroup.id, today) : null;
    const serialNumber = extractSerials(row.notes);
    const assetNumber = extractBarcode(row.notes);
    const model = extractModel(row.notes);
    const building = inferBuilding(row.location);
    const floor = inferFloor(row.location);
    const vendor = cleanOpt(row.vendor);
    const notes = cleanOpt(row.notes);
    const isUnscheduled = scheduleInfo === null;
    const isExternal =
      Boolean(scheduleInfo?.isExternalVendor) ||
      row.group === 'מעליות' ||
      row.group === 'מעלונים';
    const recordKind = row.qty === 1 ? 'individual' : 'group';

    const equipmentName =
      row.desc === row.group ? `${row.group} — ${row.location}` : `${row.desc} — ${row.location}`;

    return {
      eqId,
      name: equipmentName,
      family: row.group,
      category: row.domain,
      recordKind,
      quantity: row.qty,
      manufacturer: vendor,
      model,
      serialNumber,
      assetNumber,
      qrCode: `MECH:${eqId}`,
      location: {
        building,
        floor,
        department: row.location,
      },
      status: 'active',
      scheduleSummary: scheduleInfo
        ? {
            schedId: `SCH-${eqId}`,
            frequency: scheduleInfo.frequency,
            policy: 'fixed_calendar',
            isExternalVendor: isExternal,
            nextDueIso: scheduleInfo.nextDueIso,
          }
        : undefined,
      isUnscheduled,
      unscheduledReason: isUnscheduled
        ? 'ציוד ממופה ללא תוכנית תחזוקה מחזורית מוגדרת בלוח השנתי'
        : undefined,
      templateNote: cleanOpt(scheduleInfo?.weekNote ?? row.notes),
      serviceVendor: vendor,
      notes,
    };
  });

  const bedsSpec = getNextScheduledInfo('electric-beds', today);
  const beds: EquipmentRecord[] = DEPARTMENT_BEDS_RECORDS.map((row) => {
    const eqId = buildBedEquipmentId(row.num);
    const parts: string[] = [];
    if (row.electric > 0) parts.push(`${row.electric} מיטות חשמליות`);
    if (row.exam > 0) parts.push(`${row.exam} מיטות בדיקה`);
    if (row.cribs > 0) parts.push(`${row.cribs} לולים חשמליים`);
    const specText = parts.join(', ');
    const recordKind = row.total === 1 ? 'individual' : 'group';
    const notesText = cleanOpt([specText, row.notes].filter(Boolean).join(' | '));

    return {
      eqId,
      name: `מיטות חשמליות — ${row.dept}`,
      family: 'מיטות חשמליות',
      category: 'מיטות ומנופים',
      recordKind,
      quantity: row.total,
      qrCode: `MECH:${eqId}`,
      location: {
        building: inferBuilding(row.dept),
        department: row.dept,
      },
      status: 'active',
      scheduleSummary: bedsSpec
        ? {
            schedId: `SCH-${eqId}`,
            frequency: bedsSpec.frequency,
            policy: 'fixed_calendar',
            isExternalVendor: false,
            nextDueIso: bedsSpec.nextDueIso,
          }
        : undefined,
      isUnscheduled: !bedsSpec,
      technicalSpec: cleanOpt(specText),
      notes: notesText,
    };
  });

  return [...mapped, ...beds];
}

export function buildDemoMaintenanceSchedules(): readonly MaintenanceScheduleRecord[] {
  const today = getTodayIso();
  const schedules: MaintenanceScheduleRecord[] = [];

  for (const row of EQUIPMENT_MAPPING_RECORDS) {
    const specGroup = matchSpecGroup(row);
    if (!specGroup) continue;
    const scheduleInfo = getNextScheduledInfo(specGroup.id, today);
    if (!scheduleInfo) continue;
    const eqId = buildEquipmentId(row.num);
    const primaryDuty =
      specGroup.duties.find(
        (d) =>
          (scheduleInfo.isExternalVendor && d.frequency === 'external') ||
          mapSpecFreqToMaintenanceFreq(d.frequency) === scheduleInfo.frequency,
      ) ?? specGroup.duties[0];

    const isExternal =
      scheduleInfo.isExternalVendor || row.group === 'מעליות' || row.group === 'מעלונים';

    schedules.push({
      schedId: `SCH-${eqId}`,
      eqId,
      eqName:
        row.desc === row.group ? `${row.group} — ${row.location}` : `${row.desc} — ${row.location}`,
      department: row.location,
      building: inferBuilding(row.location),
      title: `טיפול ${MAINTENANCE_SPEC_FREQUENCY_LABELS[primaryDuty.frequency]} — ${row.group}`,
      frequency: scheduleInfo.frequency,
      policy: 'fixed_calendar',
      isExternalVendor: isExternal,
      anchorIso: scheduleInfo.nextDueIso,
      nextDueIso: scheduleInfo.nextDueIso,
      templateNote: cleanOpt(primaryDuty.text),
      isArchived: false,
    });
  }

  // Group schedule summary for electric beds per department
  const bedsSpec = getNextScheduledInfo('electric-beds', today);
  const bedsGroup = MAINTENANCE_SPECS.find((g) => g.id === 'electric-beds');
  if (bedsSpec && bedsGroup && bedsGroup.duties[0]) {
    for (const row of DEPARTMENT_BEDS_RECORDS) {
      const eqId = buildBedEquipmentId(row.num);
      schedules.push({
        schedId: `SCH-${eqId}`,
        eqId,
        eqName: `מיטות חשמליות — ${row.dept}`,
        department: row.dept,
        building: inferBuilding(row.dept),
        title: `בדיקה שנתית — מיטות חשמליות (${row.total})`,
        frequency: bedsSpec.frequency,
        policy: 'fixed_calendar',
        isExternalVendor: false,
        anchorIso: bedsSpec.nextDueIso,
        nextDueIso: bedsSpec.nextDueIso,
        templateNote: cleanOpt(bedsGroup.duties[0].text),
        isArchived: false,
      });
    }
  }

  return schedules.sort((a, b) => a.nextDueIso.localeCompare(b.nextDueIso));
}

export function buildDemoTasks(): readonly OperationalTask[] {
  return [];
}

export function buildDemoUpcomingInspections(): readonly UpcomingInspectionPreview[] {
  return buildDemoMaintenanceSchedules()
    .slice(0, 12)
    .map((s) => ({
      schedId: s.schedId,
      eqId: s.eqId,
      eqName: s.eqName,
      locationLabel: `${s.building} · ${s.department}`,
      frequency: s.frequency,
      policy: s.policy,
      dueIso: s.nextDueIso,
      isExternalVendor: s.isExternalVendor,
    }));
}

export function buildDemoAlerts(): readonly OperationalAlert[] {
  return [];
}

const FORM_FAMILY_MAP: Record<string, string> = {
  us80: 'אמבטיות אולטרסוניק',
  bedpan: 'שוטפי סירים',
  'autoclave-m': 'אוטוקלבים',
  'autoclave-q': 'אוטוקלבים',
  'autoclave-y': 'אוטוקלבים',
  cookchill: 'טרמינלים לחימום אוכל',
  compressors: 'מדחסי אוויר',
  beds: 'מיטות חשמליות',
  'miele-q': 'מכונות שטיפה',
  'miele-y': 'מכונות שטיפה',
  pumps: 'משאבות מים חמים',
  hoists: 'מנופי הרמת אדם',
  kitchen: 'ציוד מטבח',
  dryers: 'ארונות ייבוש',
};

export const DEMO_INSPECTION_TEMPLATES: readonly InspectionTemplate[] =
  PRINTABLE_INSPECTION_FORMS.map((form) => {
    const items: InspectionTemplateItem[] = [];
    const mandatoryIndices: number[] = [];
    const hasParams = Array.isArray(form.params) && form.params.length > 0;

    if (hasParams && form.params) {
      form.params.forEach((param) => {
        const idx = items.length;
        items.push({
          index: idx,
          section: 'סעיפי בדיקה',
          label: param,
          isMandatory: true,
          isCritical: false,
        });
        mandatoryIndices.push(idx);
      });
    }

    form.items.forEach((item) => {
      const idx = items.length;
      const fullLabel = item.detail ? `${item.label} (${item.detail})` : item.label;
      items.push({
        index: idx,
        section: hasParams ? form.colHeader : 'סעיפי בדיקה',
        label: fullLabel,
        isMandatory: !hasParams,
        isCritical: false,
      });
      if (!hasParams) {
        mandatoryIndices.push(idx);
      }
    });

    return {
      templateId: `TPL-${form.id.toUpperCase()}`,
      title: form.title,
      model: form.items.length > 8 ? 'fleet_round' : 'single_equipment',
      equipmentFamily: FORM_FAMILY_MAP[form.id],
      version: 1,
      requireNaJustification: true,
      mandatoryItemIndices: mandatoryIndices,
      criticalItemIndices: [],
      items,
      isDemoTemplate: false,
      isArchived: false,
    };
  });

function buildRealContacts(): readonly ContactPreview[] {
  const contacts: ContactPreview[] = [
    {
      contactId: 'CNT-INT-ELECTRO',
      name: 'יחידת אלקטרו־מכניקה',
      roleTitle: 'יחידת תחזוקה מרכזית',
      departmentOrVendor: 'יחידת אלקטרו־מכניקה',
      phone: '',
      kind: 'department',
      linkedEquipmentIds: [],
      notes: 'יחידת התחזוקה המרכזית של מרכז רפואי ברזילי.',
      isArchived: false,
    },
    {
      contactId: 'CNT-INT-CSSD',
      name: 'אספקה סטרילית',
      roleTitle: 'מחלקת ציוד עיקור ושטיפה',
      departmentOrVendor: 'אספקה סטרילית',
      phone: '',
      kind: 'department',
      linkedEquipmentIds: EQUIPMENT_MAPPING_RECORDS.filter((r) =>
        r.location.includes('אספקה סטרילית'),
      ).map((r) => buildEquipmentId(r.num)),
      notes: 'תיאום תחזוקה לציוד עיקור, שטיפה, ייבוש ואולטרסוניק.',
      isArchived: false,
    },
    {
      contactId: 'CNT-INT-KITCHEN',
      name: 'מטבח מרכזי',
      roleTitle: 'ציוד מטבח ועגלות חימום',
      departmentOrVendor: 'מטבח מרכזי',
      phone: '',
      kind: 'department',
      linkedEquipmentIds: EQUIPMENT_MAPPING_RECORDS.filter((r) => r.location.includes('מטבח')).map(
        (r) => buildEquipmentId(r.num),
      ),
      notes: 'תיאום טיפולים לסירי קיטור, תנורים, מדיחים, מיקסרים ומסועים.',
      isArchived: false,
    },
  ];

  const byVendor = new Map<string, string[]>();
  for (const row of EQUIPMENT_MAPPING_RECORDS) {
    const vendor = row.vendor.trim();
    if (!vendor) continue;
    const eqId = buildEquipmentId(row.num);
    const list = byVendor.get(vendor) ?? [];
    list.push(eqId);
    byVendor.set(vendor, list);
  }

  // Also include scheduled external vendors from maintenance specs
  const extraExternalVendors = [
    {vendor: 'י. יניר', roleTitle: 'ניקוי כימי שנתי לאוטוקלבים'},
    {vendor: 'טרייטל', roleTitle: 'ניקוי מסנני עמודות מים'},
  ];
  for (const ext of extraExternalVendors) {
    if (!byVendor.has(ext.vendor)) {
      byVendor.set(
        ext.vendor,
        EQUIPMENT_MAPPING_RECORDS.filter((r) => r.group === 'אוטוקלבים').map((r) =>
          buildEquipmentId(r.num),
        ),
      );
    }
  }

  let vendorIdx = 1;
  for (const [vendor, eqIds] of Array.from(byVendor.entries()).sort(([a], [b]) =>
    a.localeCompare(b, 'he'),
  )) {
    const extra = extraExternalVendors.find((e) => e.vendor === vendor);
    contacts.push({
      contactId: `CNT-VND-${String(vendorIdx).padStart(2, '0')}`,
      name: vendor,
      roleTitle: extra?.roleTitle ?? 'ספק / נותן שירות',
      departmentOrVendor: vendor,
      phone: '',
      kind: 'vendor',
      linkedEquipmentIds: eqIds,
      notes: `מקושר ל־${eqIds.length} רשומות ציוד במפת הציוד.`,
      isArchived: false,
    });
    vendorIdx += 1;
  }

  return contacts;
}

export const DEMO_CONTACTS: readonly ContactPreview[] = buildRealContacts();

export function buildDemoKnowledgeEntries(): readonly KnowledgeEntry[] {
  const today = getTodayIso();
  return MAINTENANCE_SPECS.map((group) => {
    const linkedEquipmentIds = EQUIPMENT_MAPPING_RECORDS.filter(
      (row) => matchSpecGroup(row)?.id === group.id,
    ).map((row) => buildEquipmentId(row.num));
    const serialNote = EQUIPMENT_SERIAL_RECORDS.filter((s) =>
      group.name.includes(s.type) || s.name.includes(group.searchKeyword),
    )
      .map((s) => `${s.name}: ${s.serial}`)
      .join(' | ');

    return {
      docId: `KNW-SPEC-${group.id.toUpperCase()}`,
      code: `SPEC-${String(group.order).padStart(2, '0')}`,
      title: `מפרט תחזוקה — ${group.name}`,
      equipmentFamily: group.name,
      linkedEquipmentIds,
      kind: 'guide',
      summary: group.duties
        .map((d) => `${MAINTENANCE_SPEC_FREQUENCY_LABELS[d.frequency]}: ${d.text}`)
        .join(' '),
      diagnosticSteps: group.duties.map(
        (d) => `[${MAINTENANCE_SPEC_FREQUENCY_LABELS[d.frequency]}] ${d.text}`,
      ),
      partsNote: cleanOpt(serialNote),
      updatedIso: today,
      isArchived: false,
    };
  });
}

export const DEMO_KNOWLEDGE: readonly KnowledgePreview[] = buildDemoKnowledgeEntries().map(
  ({docId, code, title, equipmentFamily, partsNote, kind}) => ({
    docId,
    code,
    title,
    relatedModel: equipmentFamily,
    partsNote,
    kind,
  }),
);

export function buildDemoCorrectiveActions(): readonly CorrectiveActionRecord[] {
  return [];
}

export function buildDemoVendorCertificates(): readonly VendorCertificateRecord[] {
  return [];
}

export function buildDemoTechnicalDocuments(): readonly TechnicalDocumentRecord[] {
  return [];
}
