/**
 * MECHANIX — Single Source of Truth (ביה״ח ברזילי אשקלון)
 *
 * קובץ מקור אמת יחיד ונקי (ללא תגיות HTML) שמאחד את כל נתוני האמת של
 * צוות אלקטרו-מכניקה: אנשי קשר, ספקים, מלאי ציוד (193), מיטות ולולים (518),
 * טפסי ביקורת, מפרטי טיפולים, וכללי תזמון שמייצרים אוטומטית את לוח השנה
 * ואת מטריצת הרבעונים.
 *
 * הערה: הקובץ אינו מחליף אוטומטית את mockData.ts עד לחיבור הרכיבים באתר.
 */

/* ==========================================================================
   1. TYPES & ENUMS
   ========================================================================== */

export type FrequencyKey = 'monthly' | 'quarterly' | 'annual' | 'external';

/**
 * מצב תחזוקה של פריט מלאי:
 * - scheduled: בטיפול מונע פנימי תקופתי (ומעקב חיצוני אם יש)
 * - external_only: ללא טיפול פנימי תקופתי; נבדק רק בביקורת/טיפול חיצוני (למשל אוטוקלב 85L חדר ניתוח)
 * - reactive: טיפול לפי קריאה / תקלה נקודתית בלבד (למשל עגלות חימום)
 * - excluded: מוחרג מטיפול מונע בשלב זה
 */
export type MaintenanceMode =
  | 'scheduled'
  | 'external_only'
  | 'reactive'
  | 'excluded';

/**
 * 3 מצבי תזמון למשימות בלוח השנה:
 * - fixed_week: שבוע קבוע בחודש (1..4) — לטיפולים פנימיים סדירים
 * - month_window: חלון חודשי מתגלגל ללא יום נעול — יוצג כרצועת משימות לתיאום בראש החודש
 * - exact_date: תאריך מדויק לאחר תיאום מול ספק/בודק
 */
export type ScheduleMode = 'fixed_week' | 'month_window' | 'exact_date';

export type ScheduleCoordinationStatus = 'pending_coordination' | 'scheduled' | 'completed';

export interface OrganizationMeta {
  brand: string;
  teamName: string;
  department: string;
  hospital: string;
  kicker: string;
  baselineYear: number;
  lastInventoryUpdate: string;
}

export interface FrequencyMeta {
  key: FrequencyKey;
  label: string;
  colorHex: string;
  overridePriority: number; // annual (3) > quarterly (2) > monthly (1); external (0) runs alongside
}

export interface InternalContact {
  id: string;
  label: string;
  name: string;
  role: string;
  phone: string;
}

export interface ExternalVendor {
  id: string;
  name: string;
  categories: string[];
  contactName: string | null;
  phone: string | null;
  email: string | null;
  notes?: string;
}

export interface EquipmentDomain {
  id: string;
  label: string;
}

export interface EquipmentFamily {
  id: string;
  domainId: string;
  label: string;
  maintenanceMode: MaintenanceMode;
  formIds: string[];
  specId: string | null;
}

export interface SteamGeneratorComponent {
  label: string;
  serialNumber: string;
  manufacturer: string;
  externalInspectionMonth: number; // 12 = דצמבר (בודק מוסמך)
}

export interface InventoryAsset {
  id: string;
  num: number;
  domainId: string;
  familyId: string;
  location: string;
  description: string;
  quantity: number;
  maintenanceMode: MaintenanceMode;
  manufacturer: string | null;
  vendorIds: string[];
  model: string | null;
  volume: string | null;
  powerSpec: string | null;
  barcode: string | null;
  serialNumbers: Array<string | null>;
  /** מחולל קיטור משולב כחלק מהאוטוקלב (אינו נספר כשורה נפרדת במלאי) */
  integratedSteamGenerators?: SteamGeneratorComponent[];
  /** שדות מעקב להשלמה (מדחסי אוויר / פילטר HEPA וכו׳) */
  trackingPlaceholders?: {
    currentWorkingHours?: number | null;
    serviceIntervalHours?: string | null;
    lastAuthorizedInspectionDate?: string | null;
    authorizedInspectionIntervalMonths?: number | null;
    hepaLastReplacedDate?: string | null;
    hepaIntervalYears?: number | null;
  };
  notes?: string;
}

export interface BedDepartmentRecord {
  id: string;
  num: number;
  department: string;
  electricBeds: number;
  examBeds: number;
  electricCribs: number;
  total: number;
  notes?: string;
}

export interface InspectionFormTemplate {
  id: string;
  tabLabel: string;
  title: string;
  frequency: Exclude<FrequencyKey, 'external'>;
  weekLabel: string;
  columnHeader: string;
  splitColumns?: boolean;
  compact?: boolean;
  /** קישור מובנה למחלקות המיטות כאשר הטופס נגזר מ-BEDS_BY_DEPARTMENT */
  derivedFromBeds?: boolean;
  items: string[];
  parameters?: string[];
  notes?: string;
}

export interface MaintenanceSpecItem {
  frequency: FrequencyKey;
  text: string;
}

export interface MaintenanceSpecGroup {
  id: string;
  familyId: string;
  name: string;
  items: MaintenanceSpecItem[];
}

export interface ScheduleRule {
  id: string;
  title: string;
  familyId: string;
  frequency: FrequencyKey;
  /**
   * מפתח קבוצה לחוק הדריסה (annual > quarterly > monthly).
   * כללים פנימיים עם אותו overrideGroup באותו חודש/שבוע יידרסו ע״י התדירות הגבוהה יותר.
   */
  overrideGroup?: string;
  months: number[]; // 1..12
  scheduleMode: ScheduleMode;
  weekOfMonth?: 1 | 2 | 3 | 4;
  exactDate?: string | null; // YYYY-MM-DD (כשמצב exact_date)
  coordinationStatus?: ScheduleCoordinationStatus;
  scopeSummary: string;
  formId: string | null;
  specId: string | null;
  assetIds?: string[];
  vendorId?: string | null;
  notes?: string;
}

export interface MechanixDocumentRecord {
  id: string;
  title: string;
  category: 'ספר יצרן' | 'נוהל עבודה' | 'הוראות בטיחות' | 'תרשים טכני' | 'תעודת ולידציה' | 'בודק מוסמך';
  familyId: string | null;
  assetIds: string[];
  fileName: string | null;
  updatedAt: string | null;
  notes?: string;
}

export interface ResolvedCalendarEvent {
  ruleId: string;
  title: string;
  familyId: string;
  frequency: FrequencyKey;
  scheduleMode: ScheduleMode;
  year: number;
  month: number; // 1..12
  quarter: 1 | 2 | 3 | 4;
  weekOfMonth?: 1 | 2 | 3 | 4;
  /** יום בחודש (1..31) — קיים רק עבור fixed_week / exact_date */
  dayOfMonth: number | null;
  dateIso: string | null;
  coordinationStatus: ScheduleCoordinationStatus;
  scopeSummary: string;
  formId: string | null;
  specId: string | null;
  notes?: string;
}

/* ==========================================================================
   2. ORGANIZATION, FREQUENCIES & CONTACTS
   ========================================================================== */

export const ORGANIZATION: OrganizationMeta = {
  brand: 'MECHANIX',
  teamName: 'צוות אלקטרו-מכניקה',
  department: 'המחלקה לשירותים טכניים',
  hospital: 'ביה״ח ברזילי אשקלון',
  kicker: 'צוות אלקטרו-מכניקה // המחלקה לשירותים טכניים // ביה״ח ברזילי אשקלון',
  baselineYear: 2027,
  lastInventoryUpdate: '2026-12-06',
};

export const FREQUENCY_META: Record<FrequencyKey, FrequencyMeta> = {
  monthly: {
    key: 'monthly',
    label: 'חודשי',
    colorHex: '#00C83C',
    overridePriority: 1,
  },
  quarterly: {
    key: 'quarterly',
    label: 'תלת־חודשי',
    colorHex: '#FF6D00',
    overridePriority: 2,
  },
  annual: {
    key: 'annual',
    label: 'שנתי',
    colorHex: '#007FFF',
    overridePriority: 3,
  },
  external: {
    key: 'external',
    label: 'חיצוני / בודק מוסמך',
    colorHex: '#8F00FF',
    overridePriority: 0,
  },
};

export const INTERNAL_CONTACTS: InternalContact[] = [
  { id: 'ic-duty', label: 'תורן אלקטרו-מכניקה', name: 'תורן אלקטרו-מכניקה', role: 'מוקד תורנות', phone: '4507' },
  { id: 'ic-shimon', label: 'שמעון', name: 'שמעון', role: 'צוות אלקטרו-מכניקה', phone: '053-7678323' },
  { id: 'ic-chaim', label: 'חיים', name: 'חיים', role: 'צוות אלקטרו-מכניקה', phone: '053-7678284' },
  { id: 'ic-yossi', label: 'יוסי', name: 'יוסי', role: 'צוות אלקטרו-מכניקה', phone: '054-2039976' },
  { id: 'ic-adir', label: 'אדיר', name: 'אדיר', role: 'צוות אלקטרו-מכניקה', phone: '052-4634663' },
];

/**
 * שמות ספקים / יצרנים / קבלנים שחולצו מנתוני האמת — פרטי התקשרות להשלמה.
 */
export const EXTERNAL_VENDORS: ExternalVendor[] = [
  { id: 'v-tuttnauer', name: 'Tuttnauer', categories: ['אוטוקלבים', 'אולטרסוניק', 'מכונות שטיפה'], contactName: null, phone: null, email: null },
  { id: 'v-yanir', name: 'י. יניר', categories: ['ניקוי כימי לאוטוקלבים'], contactName: null, phone: null, email: null },
  { id: 'v-treitel', name: 'טרייטל', categories: ['ניקוי מסנני עמודות מים'], contactName: null, phone: null, email: null },
  { id: 'v-yagev', name: 'יגב (Miele)', categories: ['מכונות שטיפה Miele'], contactName: null, phone: null, email: null },
  { id: 'v-steelco', name: 'Steelco', categories: ['ארונות ייבוש', 'אולטרסוניק', 'מכונות שטיפה'], contactName: null, phone: null, email: null },
  { id: 'v-hawo', name: 'HAWO', categories: ['אוטמי שקיות'], contactName: null, phone: null, email: null },
  { id: 'v-yeruham', name: 'אוטומציה ירוחם', categories: ['מדחסי אוויר'], contactName: null, phone: null, email: null },
  { id: 'v-zohar-dalia', name: 'זוהר דליה (LAMBER)', categories: ['שוטפי סירים'], contactName: null, phone: null, email: null },
  { id: 'v-yoel', name: 'יואל', categories: ['טרמינלים לחימום אוכל', 'עגלות חימום'], contactName: null, phone: null, email: null },
  { id: 'v-electra', name: 'אלקטרה מעליות', categories: ['מעליות'], contactName: null, phone: null, email: null },
  { id: 'v-taamal', name: 'אלקטרה – תעמל מזרע', categories: ['מעלונים'], contactName: null, phone: null, email: null },
  { id: 'v-thyssen', name: 'טיסנקרופ', categories: ['מעליות'], contactName: null, phone: null, email: null },
  { id: 'v-ledico', name: 'לדיקו', categories: ['מעליות'], contactName: null, phone: null, email: null },
  { id: 'v-kone', name: 'KONE', categories: ['מעליות'], contactName: null, phone: null, email: null },
  { id: 'v-schindler', name: 'שינדלר', categories: ['מעליות'], contactName: null, phone: null, email: null },
  { id: 'v-kfir', name: 'כפיר', categories: ['מעליות'], contactName: null, phone: null, email: null },
  { id: 'v-niga', name: 'ניגא שף', categories: ['תנורי RATIONAL', 'מסועים (BLANCO)'], contactName: null, phone: null, email: null },
  { id: 'v-kiroskai', name: 'קירוסקאי-פלבם', categories: ['תנורים'], contactName: null, phone: null, email: null },
  { id: 'v-golan', name: 'שירותי גולן', categories: ['מדיחי תבניות'], contactName: null, phone: null, email: null },
  { id: 'v-metzger', name: 'א-מצגר (HOBART)', categories: ['מיקסרים'], contactName: null, phone: null, email: null },
  { id: 'v-nirometal', name: 'נירומטל', categories: ['מכונות לקילוף ירקות'], contactName: null, phone: null, email: null },
  { id: 'v-sheelet', name: 'שאלת', categories: ['מכונות לקיצוץ ירקות'], contactName: null, phone: null, email: null },
];

/** נשאר ריק בשלב זה עד להוספת מסמכים / ספרי יצרן / תעודות בפועל */
export const DOCUMENTS: MechanixDocumentRecord[] = [];

/* ==========================================================================
   3. DOMAINS & EQUIPMENT FAMILIES
   ========================================================================== */

export const EQUIPMENT_DOMAINS: EquipmentDomain[] = [
  { id: 'dom-sterile', label: 'עיקור ושטיפה' },
  { id: 'dom-air-water', label: 'אוויר טכני ומים' },
  { id: 'dom-elevators', label: 'מעליות ומעלונים' },
  { id: 'dom-ward', label: 'ציוד במחלקות' },
  { id: 'dom-beds-hoists', label: 'מיטות ומנופים' },
  { id: 'dom-kitchen', label: 'מטבח מרכזי' },
];

export const EQUIPMENT_FAMILIES: EquipmentFamily[] = [
  { id: 'fam-autoclaves', domainId: 'dom-sterile', label: 'אוטוקלבים ומחוללי קיטור', maintenanceMode: 'scheduled', formIds: ['autoclave-m', 'autoclave-q', 'autoclave-y'], specId: 'spec-autoclaves' },
  { id: 'fam-miele', domainId: 'dom-sterile', label: 'מכונות שטיפה MIELE', maintenanceMode: 'scheduled', formIds: ['miele-q', 'miele-y'], specId: 'spec-miele' },
  { id: 'fam-washers-other', domainId: 'dom-sterile', label: 'מכונות שטיפה (מחוץ לאספקה סטרילית)', maintenanceMode: 'excluded', formIds: [], specId: null },
  { id: 'fam-dryers', domainId: 'dom-sterile', label: 'ארונות ייבוש (Steelco)', maintenanceMode: 'scheduled', formIds: ['dryers'], specId: 'spec-dryers' },
  { id: 'fam-sealers', domainId: 'dom-sterile', label: 'אוטמי שקיות (HAWO)', maintenanceMode: 'excluded', formIds: [], specId: null },
  { id: 'fam-ultrasonic', domainId: 'dom-sterile', label: 'אמבטיות אולטרסוניק', maintenanceMode: 'scheduled', formIds: ['us80'], specId: 'spec-ultrasonic' },
  { id: 'fam-cart-washer', domainId: 'dom-sterile', label: 'שוטף עגלות מעבר', maintenanceMode: 'excluded', formIds: [], specId: null },
  { id: 'fam-compressors', domainId: 'dom-air-water', label: 'מדחסי אוויר טכני', maintenanceMode: 'scheduled', formIds: ['compressors'], specId: 'spec-compressors' },
  { id: 'fam-pumps', domainId: 'dom-air-water', label: 'משאבות מים חמים', maintenanceMode: 'scheduled', formIds: ['pumps'], specId: 'spec-pumps' },
  { id: 'fam-elevators', domainId: 'dom-elevators', label: 'מעליות', maintenanceMode: 'external_only', formIds: [], specId: 'spec-elevators' },
  { id: 'fam-platform-lifts', domainId: 'dom-elevators', label: 'מעלונים', maintenanceMode: 'excluded', formIds: [], specId: null },
  { id: 'fam-bedpan', domainId: 'dom-ward', label: 'שוטפי סירים', maintenanceMode: 'scheduled', formIds: ['bedpan'], specId: 'spec-bedpan' },
  { id: 'fam-food-terminals', domainId: 'dom-ward', label: 'טרמינלים לחימום אוכל', maintenanceMode: 'scheduled', formIds: ['food-terminals'], specId: 'spec-food-terminals' },
  { id: 'fam-warming-carts', domainId: 'dom-ward', label: 'עגלות חימום', maintenanceMode: 'reactive', formIds: [], specId: null },
  { id: 'fam-hoists', domainId: 'dom-beds-hoists', label: 'מנופי הרמת אדם', maintenanceMode: 'scheduled', formIds: ['hoists'], specId: 'spec-hoists' },
  { id: 'fam-beds', domainId: 'dom-beds-hoists', label: 'מיטות חשמליות ולולים', maintenanceMode: 'scheduled', formIds: ['beds'], specId: 'spec-beds' },
  { id: 'fam-kitchen', domainId: 'dom-kitchen', label: 'ציוד מטבח מרכזי', maintenanceMode: 'scheduled', formIds: ['kitchen'], specId: 'spec-kitchen' },
];

/* ==========================================================================
   4. INVENTORY ASSETS (193 UNITS: 172 ORIGINAL + 21 SPLIT WARMING CARTS)
   ========================================================================== */

export const INVENTORY_ASSETS: InventoryAsset[] = [
  /* --- עיקור ושטיפה --- */
  {
    id: 'inv-001', num: 1, domainId: 'dom-sterile', familyId: 'fam-autoclaves',
    location: 'אספקה סטרילית',
    description: 'אוטוקלבים מס׳ 11, 12 ו־13 (1,000 ליטר כ״א)',
    quantity: 3, maintenanceMode: 'scheduled',
    manufacturer: 'Tuttnauer', vendorIds: ['v-tuttnauer', 'v-yanir', 'v-treitel'],
    model: null, volume: '1,000 ליטר כ״א', powerSpec: null, barcode: null,
    serialNumbers: ['17120550', '14050502', '14050500'],
    integratedSteamGenerators: [
      { label: 'מחולל קיטור Tuttnauer מס׳ 11', serialNumber: '14081246', manufacturer: 'Tuttnauer', externalInspectionMonth: 12 },
      { label: 'מחולל קיטור Tuttnauer מס׳ 12', serialNumber: '17071717', manufacturer: 'Tuttnauer', externalInspectionMonth: 12 },
      { label: 'מחולל קיטור Tuttnauer מס׳ 13', serialNumber: '1303713', manufacturer: 'Tuttnauer', externalInspectionMonth: 12 },
    ],
    notes: 'מחוללי הקיטור הם חלק מכל אוטוקלב. ולידציה 12 חודשים, ניקוי כימי (י. יניר) 12 חודשים, טרייטל 12 חודשים, בודק מוסמך בדצמבר.',
  },
  {
    id: 'inv-002', num: 2, domainId: 'dom-sterile', familyId: 'fam-autoclaves',
    location: 'חדר ניתוח',
    description: 'אוטוקלב חדר ניתוח (85 ליטר)',
    quantity: 1, maintenanceMode: 'external_only',
    manufacturer: 'Tuttnauer', vendorIds: ['v-tuttnauer', 'v-yanir'],
    model: null, volume: '85 ליטר', powerSpec: null, barcode: null,
    serialNumbers: ['18030131'],
    notes: 'שייך לחדר ניתוח. ללא טיפול פנימי תקופתי — עובר ולידציה (דצמ׳), ניקוי כימי (נוב׳) ובודק מוסמך (דצמ׳).',
  },
  {
    id: 'inv-003', num: 3, domainId: 'dom-sterile', familyId: 'fam-autoclaves',
    location: 'מרפאת שיניים בסיכון',
    description: 'אוטוקלב מרפאת שיניים – ילדים (T-Top, 23 ליטר)',
    quantity: 1, maintenanceMode: 'excluded',
    manufacturer: 'Tuttnauer', vendorIds: ['v-tuttnauer'],
    model: 'T-Top', volume: '23 ליטר', powerSpec: null, barcode: null,
    serialNumbers: ['FD27B2511191'],
    notes: 'ללא טיפול תקופתי, ניקוי כימי או ולידציה.',
  },
  {
    id: 'inv-004', num: 4, domainId: 'dom-sterile', familyId: 'fam-autoclaves',
    location: 'מרפאת שיניים בסיכון',
    description: 'אוטוקלב מרפאת שיניים – מבוגרים (T-Edge, 23 ליטר)',
    quantity: 1, maintenanceMode: 'excluded',
    manufacturer: 'Tuttnauer', vendorIds: ['v-tuttnauer'],
    model: 'T-Edge', volume: '23 ליטר', powerSpec: null, barcode: null,
    serialNumbers: ['23091223'],
    notes: 'ללא טיפול תקופתי, ניקוי כימי או ולידציה.',
  },
  {
    id: 'inv-005', num: 5, domainId: 'dom-sterile', familyId: 'fam-miele',
    location: 'אספקה סטרילית',
    description: 'מכונות שטיפה Miele מס׳ 1 עד 3',
    quantity: 3, maintenanceMode: 'scheduled',
    manufacturer: 'Miele', vendorIds: ['v-yagev'],
    model: null, volume: null, powerSpec: null, barcode: null,
    serialNumbers: ['74404730', '74378363', '74378579'],
    notes: 'פנימי שבוע 1 (תלת־חודשי מרץ/יוני/ספט׳; שנתי החלפת מסנני מים בדצמ׳ דורס רבעוני). חיצוני יגב שבוע 3 בספטמבר.',
  },
  {
    id: 'inv-006', num: 6, domainId: 'dom-sterile', familyId: 'fam-washers-other',
    location: 'חדר ניתוח',
    description: 'מכונת שטיפה Steelco',
    quantity: 1, maintenanceMode: 'excluded',
    manufacturer: 'Steelco', vendorIds: ['v-steelco'],
    model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [null],
    notes: 'מוחרג מטיפול תקופתי כרגע.',
  },
  {
    id: 'inv-007', num: 7, domainId: 'dom-sterile', familyId: 'fam-washers-other',
    location: 'בית מרקחת',
    description: 'מכונת שטיפה',
    quantity: 1, maintenanceMode: 'excluded',
    manufacturer: null, vendorIds: [],
    model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [null],
    notes: 'מוחרג מטיפול תקופתי כרגע.',
  },
  {
    id: 'inv-008', num: 8, domainId: 'dom-sterile', familyId: 'fam-washers-other',
    location: 'מטבח חלב',
    description: 'מכונות שטיפה לבקבוקים (Miele ו־Tuttnauer)',
    quantity: 2, maintenanceMode: 'excluded',
    manufacturer: 'Miele / Tuttnauer', vendorIds: ['v-yagev', 'v-tuttnauer'],
    model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [null, null],
    notes: 'מוחרג מטיפול תקופתי כרגע.',
  },
  {
    id: 'inv-009', num: 9, domainId: 'dom-sterile', familyId: 'fam-dryers',
    location: 'אספקה סטרילית',
    description: 'ארונות ייבוש Steelco מס׳ 1 ו־2',
    quantity: 2, maintenanceMode: 'scheduled',
    manufacturer: 'Steelco', vendorIds: ['v-steelco'],
    model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [null, null],
    trackingPlaceholders: { hepaLastReplacedDate: null, hepaIntervalYears: 5 },
    notes: 'החלפת פילטר אוויר שנתי (יוני שבוע 4); פילטר HEPA כל 5 שנים — תאריך החלפה אחרון להשלמה.',
  },
  {
    id: 'inv-010', num: 10, domainId: 'dom-sterile', familyId: 'fam-sealers',
    location: 'אספקה סטרילית',
    description: 'אוטמי שקיות HAWO',
    quantity: 3, maintenanceMode: 'excluded',
    manufacturer: 'HAWO', vendorIds: ['v-hawo'],
    model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [null, null, null],
    notes: 'מוחרג מטיפול תקופתי כרגע.',
  },
  {
    id: 'inv-011', num: 11, domainId: 'dom-sterile', familyId: 'fam-ultrasonic',
    location: 'אספקה סטרילית',
    description: 'אמבטיות אולטרסוניק (Tuttnauer ×2 + Steelco ×1)',
    quantity: 3, maintenanceMode: 'scheduled',
    manufacturer: 'Tuttnauer / Steelco', vendorIds: ['v-tuttnauer', 'v-steelco'],
    model: null, volume: null, powerSpec: null, barcode: null,
    serialNumbers: ['1809210KJ034', '1809210EY023', null],
    notes: 'מספר סידורי של יחידת Steelco ה-3 להשלמה. תלת־חודשי בשבוע 2 (מרץ, יוני, ספטמבר, דצמבר).',
  },
  {
    id: 'inv-012', num: 12, domainId: 'dom-sterile', familyId: 'fam-cart-washer',
    location: 'אספקה סטרילית',
    description: 'שוטף עגלות מעבר',
    quantity: 1, maintenanceMode: 'excluded',
    manufacturer: null, vendorIds: [],
    model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [null],
    notes: 'נוסף לפי המיפוי המאוחד 06.12.2026. מוחרג מטיפול תקופתי כרגע.',
  },

  /* --- אוויר טכני ומים --- */
  {
    id: 'inv-013', num: 13, domainId: 'dom-air-water', familyId: 'fam-compressors',
    location: 'מאגר 300/600', description: 'מדחס אוויר', quantity: 2, maintenanceMode: 'scheduled',
    manufacturer: null, vendorIds: ['v-yeruham'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [],
    trackingPlaceholders: { currentWorkingHours: null, serviceIntervalHours: '4000/8000', lastAuthorizedInspectionDate: null, authorizedInspectionIntervalMonths: 26 },
    notes: 'טיפול 4000/8000 שעות (אוטומציה ירוחם); בודק בטיחות כל 26 חודשים (להשלמה).',
  },
  {
    id: 'inv-014', num: 14, domainId: 'dom-air-water', familyId: 'fam-compressors',
    location: 'טקסטיל', description: 'מדחס אוויר', quantity: 1, maintenanceMode: 'scheduled',
    manufacturer: null, vendorIds: ['v-yeruham'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [],
    trackingPlaceholders: { currentWorkingHours: null, serviceIntervalHours: '4000/8000', lastAuthorizedInspectionDate: null, authorizedInspectionIntervalMonths: 26 },
  },
  {
    id: 'inv-015', num: 15, domainId: 'dom-air-water', familyId: 'fam-compressors',
    location: 'תחבורה', description: 'מדחס אוויר', quantity: 1, maintenanceMode: 'scheduled',
    manufacturer: null, vendorIds: ['v-yeruham'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [],
    trackingPlaceholders: { currentWorkingHours: null, serviceIntervalHours: '4000/8000', lastAuthorizedInspectionDate: null, authorizedInspectionIntervalMonths: 26 },
  },
  {
    id: 'inv-016', num: 16, domainId: 'dom-air-water', familyId: 'fam-compressors',
    location: 'מרפאת שיניים בסיכון', description: 'מדחס אוויר', quantity: 2, maintenanceMode: 'scheduled',
    manufacturer: null, vendorIds: ['v-yeruham'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [],
    trackingPlaceholders: { currentWorkingHours: null, serviceIntervalHours: '4000/8000', lastAuthorizedInspectionDate: null, authorizedInspectionIntervalMonths: 26 },
  },

  /* --- מעליות ומעלונים (30 מעליות + 3 מעלונים) --- */
  { id: 'inv-017', num: 17, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'נשים', description: 'מעלית טיסנקרופ', quantity: 1, maintenanceMode: 'external_only', manufacturer: 'טיסנקרופ', vendorIds: ['v-thyssen'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'בודק מוסמך חצי־שנתי (פברואר ואוגוסט).' },
  { id: 'inv-018', num: 18, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מרכז שיקום', description: 'מעליות לדיקו', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'לדיקו', vendorIds: ['v-ledico'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'בודק מוסמך חצי־שנתי (פברואר ואוגוסט).' },
  { id: 'inv-019', num: 19, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מרפאות חוץ', description: 'מעליות KONE', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'KONE', vendorIds: ['v-kone'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'בודק מוסמך חצי־שנתי (פברואר ואוגוסט).' },
  { id: 'inv-020', num: 20, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'פגייה', description: 'מעליות שינדלר', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'שינדלר', vendorIds: ['v-schindler'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'בודק מוסמך חצי־שנתי (פברואר ואוגוסט).' },
  { id: 'inv-021', num: 21, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'בניין אשפוז', description: 'מעליות כפיר', quantity: 2, maintenanceMode: 'external_only', manufacturer: 'כפיר', vendorIds: ['v-kfir'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'בודק מוסמך חצי־שנתי (פברואר ואוגוסט).' },
  { id: 'inv-022', num: 22, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מבנה כירורגי, כניסה למתחם אתנחתא', description: 'מעליות אלקטרה, מס׳ 21, 22, 23', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['21', '22', '23'] },
  { id: 'inv-023', num: 23, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מבנה כירורגי, כניסה לחדר ניתוח', description: 'מעליות אלקטרה, מס׳ 26, 27, 28', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['26', '27', '28'] },
  { id: 'inv-024', num: 24, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'בניין אשפוז, ליד שילב', description: 'מעליות אלקטרה, מס׳ 11, 12, 13', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['11', '12', '13'] },
  { id: 'inv-025', num: 25, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מבנה כירורגי, ליד ילדים וט״נ ילדים', description: 'מעליות אלקטרה, מס׳ 37, 38', quantity: 2, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['37', '38'] },
  { id: 'inv-026', num: 26, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מבנה כירורגי, בתוך ילדים וט״נ ילדים', description: 'מעליות אלקטרה, מס׳ 35, 36', quantity: 2, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['35', '36'] },
  { id: 'inv-027', num: 27, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'מבנה 400, ליד נוירולוגיה', description: 'מעלית אלקטרה, מס׳ 5', quantity: 1, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['5'] },
  { id: 'inv-028', num: 28, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'בניין אשפוז, בתוך שיקום לב', description: 'מעלית אלקטרה, מס׳ 1', quantity: 1, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['1'] },
  { id: 'inv-029', num: 29, domainId: 'dom-elevators', familyId: 'fam-elevators', location: 'אספקה סטרילית', description: 'מעליות אלקטרה, מס׳ 32, 33, 34', quantity: 3, maintenanceMode: 'external_only', manufacturer: 'אלקטרה מעליות', vendorIds: ['v-electra'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: ['32', '33', '34'] },
  { id: 'inv-030', num: 30, domainId: 'dom-elevators', familyId: 'fam-platform-lifts', location: 'רמפה · קומה -2', description: 'מעלון, תעמל מזרע', quantity: 1, maintenanceMode: 'excluded', manufacturer: 'אלקטרה – תעמל מזרע', vendorIds: ['v-taamal'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'במת הרמה / מעלון. מוחרג מטיפול תקופתי כרגע.' },
  { id: 'inv-031', num: 31, domainId: 'dom-elevators', familyId: 'fam-platform-lifts', location: 'טקסטיל', description: 'מעלון, תעמל מזרע', quantity: 1, maintenanceMode: 'excluded', manufacturer: 'אלקטרה – תעמל מזרע', vendorIds: ['v-taamal'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'מוחרג מטיפול תקופתי כרגע.' },
  { id: 'inv-032', num: 32, domainId: 'dom-elevators', familyId: 'fam-platform-lifts', location: 'מטבח', description: 'מעלון, תעמל מזרע', quantity: 1, maintenanceMode: 'excluded', manufacturer: 'אלקטרה – תעמל מזרע', vendorIds: ['v-taamal'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'מוחרג מטיפול תקופתי כרגע.' },

  /* --- ציוד במחלקות: שוטפי סירים (20) --- */
  { id: 'inv-033', num: 33, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'פסיכיאטריה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000016009', serialNumbers: [] },
  { id: 'inv-034', num: 34, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'גריאטריה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-035', num: 35, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'פנימית ד׳', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000044455', serialNumbers: [] },
  { id: 'inv-036', num: 36, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'נשים', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '0000044460', serialNumbers: [] },
  { id: 'inv-037', num: 37, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'יולדות', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'אין ברקוד' },
  { id: 'inv-038', num: 38, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'חדר לידה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000044459', serialNumbers: [] },
  { id: 'inv-039', num: 39, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'פנימית א׳', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000016020', serialNumbers: [] },
  { id: 'inv-040', num: 40, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'פנימית ב׳', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '2000102', serialNumbers: [] },
  { id: 'inv-041', num: 41, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'פנימית ג׳', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000016017', serialNumbers: [] },
  { id: 'inv-042', num: 42, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'אורולוגיה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000044458', serialNumbers: [] },
  { id: 'inv-043', num: 43, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'ילדים', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '0000016015', serialNumbers: [] },
  { id: 'inv-044', num: 44, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'טיפול נמרץ לב', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000016018', serialNumbers: [] },
  { id: 'inv-045', num: 45, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'טיפול נמרץ ילדים', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000021733', serialNumbers: [] },
  { id: 'inv-046', num: 46, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'טיפול נמרץ נשימתי', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000016016', serialNumbers: [] },
  { id: 'inv-047', num: 47, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'נוירולוגיה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '2000034', serialNumbers: [] },
  { id: 'inv-048', num: 48, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'התאוששות (חדר ניתוח)', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '0000021754', serialNumbers: [] },
  { id: 'inv-049', num: 49, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'כירורגיה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '2000103', serialNumbers: [] },
  { id: 'inv-050', num: 50, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'אורתופדיה', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA JT-50', volume: null, powerSpec: null, barcode: '0000042110', serialNumbers: [] },
  { id: 'inv-051', num: 51, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'מיון שוכבים', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '0000044489', serialNumbers: [] },
  { id: 'inv-052', num: 52, domainId: 'dom-ward', familyId: 'fam-bedpan', location: 'מרכז שיקום (קומה 1)', description: 'שוטף סירים', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LAMBER', vendorIds: ['v-zohar-dalia'], model: 'SABRA LY-50', volume: null, powerSpec: null, barcode: '0000021796', serialNumbers: [] },

  /* --- ציוד במחלקות: טרמינלים לחימום אוכל (17 יחידות, מתוזמן תלת־חודשי) --- */
  { id: 'inv-053', num: 53, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'פנימית ד׳', description: 'טרמינלים לחימום אוכל', quantity: 2, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-054', num: 54, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'פנימית ה׳', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-055', num: 55, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'נוירולוגיה', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-056', num: 56, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'פנימית א׳', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-057', num: 57, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'פנימית ב׳', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-058', num: 58, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'פנימית ג׳', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-059', num: 59, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'גריאטריה', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-060', num: 60, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'קרדיולוגיה', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-061', num: 61, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'עיניים', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-062', num: 62, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'אורתופדיה', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-063', num: 63, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'כירורגיה', description: 'טרמינלים לחימום אוכל', quantity: 2, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-064', num: 64, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'ילדים', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-065', num: 65, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'שיקום', description: 'טרמינל לחימום אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-066', num: 66, domainId: 'dom-ward', familyId: 'fam-food-terminals', location: 'אורולוגיה', description: 'טרמינלים לחימום אוכל', quantity: 2, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },

  /* --- ציוד במחלקות: עגלות חימום (21 יחידות, פוצלו מהטרמינלים — טיפול לפי קריאה בלבד) --- */
  { id: 'inv-067', num: 67, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'פנימית ד׳', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-068', num: 68, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'פנימית ה׳', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-069', num: 69, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'נוירולוגיה', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-070', num: 70, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'פנימית א׳', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-071', num: 71, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'פנימית ב׳', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-072', num: 72, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'פנימית ג׳', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-073', num: 73, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'גריאטריה', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-074', num: 74, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'קרדיולוגיה', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-075', num: 75, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'עיניים', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-076', num: 76, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'אורתופדיה', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-077', num: 77, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'כירורגיה', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-078', num: 78, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'ילדים', description: 'עגלת חימום', quantity: 1, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-079', num: 79, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'שיקום', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },
  { id: 'inv-080', num: 80, domainId: 'dom-ward', familyId: 'fam-warming-carts', location: 'אורולוגיה', description: 'עגלות חימום', quantity: 2, maintenanceMode: 'reactive', manufacturer: null, vendorIds: ['v-yoel'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ללא טיפול מתוזמן — טיפול נקודתי לפי קריאה.' },

  /* --- מיטות ומנופים: מנופי הרמת אדם (23 יחידות ב-14 מיקומים) --- */
  { id: 'inv-081', num: 81, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'פנימית ד׳', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'ביקורת חודשית + בודק מוסמך שנתי (יוני).' },
  { id: 'inv-082', num: 82, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'פנימית ה׳', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-083', num: 83, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'נוירולוגיה', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-084', num: 84, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'פנימית א׳', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-085', num: 85, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'פנימית ב׳', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-086', num: 86, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'פנימית ג׳', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-087', num: 87, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'גריאטריה', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-088', num: 88, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'קרדיולוגיה', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-089', num: 89, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'עיניים', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-090', num: 90, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'אורתופדיה', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-091', num: 91, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'כירורגיה', description: 'מנוף רצפתי', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-092', num: 92, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'כירורגיה', description: 'מנופים תקרתיים', quantity: 4, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-093', num: 93, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'ילדים', description: 'מנוף הרמת אדם', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-094', num: 94, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'שיקום', description: 'מנופים ניידים', quantity: 4, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-095', num: 95, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'שיקום', description: 'מנופים תקרתיים', quantity: 2, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-096', num: 96, domainId: 'dom-beds-hoists', familyId: 'fam-hoists', location: 'בריכת השיקום', description: 'מנוף בריכה הידראולי', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },

  /* --- אוויר טכני ומים: משאבות מים חמים (21 יחידות ב-13 מיקומים) --- */
  { id: 'inv-097', num: 97, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'פסיכיאטריה', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'SAER', vendorIds: [], model: null, volume: null, powerSpec: '1 HP | 2900 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-098', num: 98, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'גריאטריה (ישנה)', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'Wilo', vendorIds: [], model: null, volume: null, powerSpec: '1.1 kW | 8 m³/h', barcode: null, serialNumbers: [] },
  { id: 'inv-099', num: 99, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'פנימית ד׳', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'Wilo', vendorIds: [], model: null, volume: null, powerSpec: '0.55 kW | 5 m³/h', barcode: null, serialNumbers: [] },
  { id: 'inv-100', num: 100, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'פנימית ד׳', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'EBARA', vendorIds: [], model: null, volume: null, powerSpec: '0.5 HP | 2850 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-101', num: 101, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'פנימית ה׳', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'SIEMENS', vendorIds: [], model: null, volume: null, powerSpec: '250 W | 2875 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-102', num: 102, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'נוירולוגיה', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'Wilo', vendorIds: [], model: null, volume: null, powerSpec: '550 W', barcode: null, serialNumbers: [] },
  { id: 'inv-103', num: 103, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'חדר ניתוח אשפוז יום', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'LEROY SOMER', vendorIds: [], model: null, volume: null, powerSpec: '0.55 kW | 1430 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-104', num: 104, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'חדר ניתוח אשפוז יום', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-105', num: 105, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'נשים', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'Pedrollo', vendorIds: [], model: null, volume: null, powerSpec: '0.5 HP | 10 m³/h', barcode: null, serialNumbers: [] },
  { id: 'inv-106', num: 106, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'יולדות', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'Wilo', vendorIds: [], model: null, volume: null, powerSpec: '0.55 kW', barcode: null, serialNumbers: [] },
  { id: 'inv-107', num: 107, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'יולדות', description: 'משאבות סחרור', quantity: 2, maintenanceMode: 'scheduled', manufacturer: 'Calpeda / DAB', vendorIds: [], model: null, volume: null, powerSpec: 'Calpeda 1 HP (2900) + DAB 0.75 HP (2890)', barcode: null, serialNumbers: [] },
  { id: 'inv-108', num: 108, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'חדר לידה', description: 'משאבות סחרור', quantity: 2, maintenanceMode: 'scheduled', manufacturer: 'DAB / GRUNDFOS', vendorIds: [], model: null, volume: null, powerSpec: 'DAB 510 W + GRUNDFOS', barcode: null, serialNumbers: [] },
  { id: 'inv-109', num: 109, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'חדר לידה', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'Pedrollo', vendorIds: [], model: null, volume: null, powerSpec: '1 HP | 2900 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-110', num: 110, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'פגייה (ישנה)', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'SAER', vendorIds: [], model: null, volume: null, powerSpec: '0.5 HP | 2900 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-111', num: 111, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'פגייה (חדשה)', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-112', num: 112, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'ביה״ס לאחיות', description: 'משאבות סחרור', quantity: 2, maintenanceMode: 'scheduled', manufacturer: 'Wilo', vendorIds: [], model: null, volume: null, powerSpec: 'Wilo 0.75 kW (2750) + משאבת סחרור נוספת', barcode: null, serialNumbers: [] },
  { id: 'inv-113', num: 113, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'מרפאות חוץ', description: 'משאבת לחץ', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'EBARA', vendorIds: [], model: null, volume: null, powerSpec: '1.8 HP | 2875 RPM', barcode: null, serialNumbers: [] },
  { id: 'inv-114', num: 114, domainId: 'dom-air-water', familyId: 'fam-pumps', location: 'מרפאות חוץ', description: 'משאבת סחרור', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'GRUNDFOS', vendorIds: [], model: null, volume: null, powerSpec: '2865 RPM', barcode: null, serialNumbers: [] },

  /* --- מטבח מרכזי (30 יחידות) --- */
  { id: 'inv-115', num: 115, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח', description: 'סירי קיטור רגילים', quantity: 5, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'טיפול תלת־חודשי + בודק מוסמך שנתי בדצמבר.' },
  { id: 'inv-116', num: 116, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח', description: 'סירי קיטור חשמליים', quantity: 2, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [], notes: 'עם מחולל קיטור עצמאי. בודק מוסמך שנתי בדצמבר.' },
  { id: 'inv-117', num: 117, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · בשרי', description: 'תנורים (RATIONAL)', quantity: 3, maintenanceMode: 'scheduled', manufacturer: 'RATIONAL', vendorIds: ['v-niga'], model: 'SCC-WE202 / CMP61', volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-118', num: 118, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · חלבי', description: 'תנורים', quantity: 2, maintenanceMode: 'scheduled', manufacturer: 'RATIONAL / קירוסקאי-פלבם', vendorIds: ['v-niga', 'v-kiroskai'], model: 'RATIONAL CMP202 + תנור חלבי', volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-119', num: 119, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · קונדיטוריה', description: 'תנורים', quantity: 2, maintenanceMode: 'scheduled', manufacturer: 'קירוסקאי-פלבם', vendorIds: ['v-kiroskai'], model: 'כולל BISTROT 1064', volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-120', num: 120, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · חלבי', description: 'מדיח תבניות', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-golan'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-121', num: 121, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · בשרי', description: 'מדיח תבניות', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-golan'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-122', num: 122, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · קונדיטוריה', description: 'מיקסר', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'HOBART', vendorIds: ['v-metzger'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-123', num: 123, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · בשרי', description: 'מיקסר', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'HOBART', vendorIds: ['v-metzger'], model: 'HOBART H-600T', volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-124', num: 124, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · חלבי', description: 'מיקסר', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'HOBART', vendorIds: ['v-metzger'], model: 'HOBART HR800', volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-125', num: 125, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח · קומה תחתונה', description: 'מכונות לקילוף ירקות', quantity: 2, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-nirometal'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-126', num: 126, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח', description: 'ג׳קוזי לשטיפת ירקות', quantity: 1, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: [], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-127', num: 127, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח', description: 'מכונות לקיצוץ ירקות', quantity: 6, maintenanceMode: 'scheduled', manufacturer: null, vendorIds: ['v-sheelet'], model: 'שאלת (גדולה)', volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-128', num: 128, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח', description: 'מסוע פס חלוקת אוכל', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'BLANCO', vendorIds: ['v-niga'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
  { id: 'inv-129', num: 129, domainId: 'dom-kitchen', familyId: 'fam-kitchen', location: 'מטבח', description: 'מסוע כלים דו־כיווני משותף לבשרי ולחלבי', quantity: 1, maintenanceMode: 'scheduled', manufacturer: 'BLANCO', vendorIds: ['v-niga'], model: null, volume: null, powerSpec: null, barcode: null, serialNumbers: [] },
];

/* ==========================================================================
   5. BEDS & ELECTRIC CRIBS (24 DEPARTMENTS = 518 UNITS)
   ========================================================================== */

export const BEDS_BY_DEPARTMENT: BedDepartmentRecord[] = [
  { id: 'bed-01', num: 1, department: 'מערך קרדיולוגי', electricBeds: 1, examBeds: 4, electricCribs: 0, total: 5 },
  { id: 'bed-02', num: 2, department: 'לב ביניים', electricBeds: 13, examBeds: 0, electricCribs: 0, total: 13 },
  { id: 'bed-03', num: 3, department: 'כלי דם / דופלקס', electricBeds: 0, examBeds: 3, electricCribs: 0, total: 3 },
  { id: 'bed-04', num: 4, department: 'גריאטריה', electricBeds: 24, examBeds: 0, electricCribs: 0, total: 24 },
  { id: 'bed-05', num: 5, department: 'פנימית א׳', electricBeds: 24, examBeds: 0, electricCribs: 0, total: 24 },
  { id: 'bed-06', num: 6, department: 'פנימית ב׳', electricBeds: 32, examBeds: 0, electricCribs: 0, total: 32 },
  { id: 'bed-07', num: 7, department: 'פנימית ג׳', electricBeds: 41, examBeds: 0, electricCribs: 0, total: 41 },
  { id: 'bed-08', num: 8, department: 'פנימית ד׳', electricBeds: 17, examBeds: 0, electricCribs: 0, total: 17 },
  { id: 'bed-09', num: 9, department: 'פנימית ה׳', electricBeds: 33, examBeds: 0, electricCribs: 0, total: 33 },
  { id: 'bed-10', num: 10, department: 'נוירולוגיה', electricBeds: 16, examBeds: 0, electricCribs: 0, total: 16 },
  { id: 'bed-11', num: 11, department: 'אורתופדיה', electricBeds: 36, examBeds: 0, electricCribs: 0, total: 36 },
  { id: 'bed-12', num: 12, department: 'מרכז שיקום', electricBeds: 35, examBeds: 11, electricCribs: 0, total: 46 },
  { id: 'bed-13', num: 13, department: 'כירורגיה', electricBeds: 36, examBeds: 0, electricCribs: 0, total: 36 },
  { id: 'bed-14', num: 14, department: 'אורולוגיה', electricBeds: 23, examBeds: 0, electricCribs: 0, total: 23 },
  { id: 'bed-15', num: 15, department: 'נפרולוגיה חדשה', electricBeds: 16, examBeds: 0, electricCribs: 0, total: 16 },
  { id: 'bed-16', num: 16, department: 'דיאליזה', electricBeds: 3, examBeds: 0, electricCribs: 0, total: 3 },
  { id: 'bed-17', num: 17, department: 'עיניים', electricBeds: 19, examBeds: 1, electricCribs: 0, total: 20 },
  { id: 'bed-18', num: 18, department: 'יולדות', electricBeds: 53, examBeds: 0, electricCribs: 0, total: 53, notes: '42 + 11 במחלקת הצנתורים הישנה' },
  { id: 'bed-19', num: 19, department: 'נשים', electricBeds: 17, examBeds: 0, electricCribs: 0, total: 17 },
  { id: 'bed-20', num: 20, department: 'היריון בסיכון', electricBeds: 13, examBeds: 0, electricCribs: 0, total: 13 },
  { id: 'bed-21', num: 21, department: 'ילדים', electricBeds: 17, examBeds: 0, electricCribs: 21, total: 38, notes: 'הלולים חשמליים' },
  { id: 'bed-22', num: 22, department: 'אשפוז יום ילדים', electricBeds: 1, examBeds: 0, electricCribs: 2, total: 3, notes: 'הלולים חשמליים' },
  { id: 'bed-23', num: 23, department: 'טיפול נמרץ ילדים', electricBeds: 2, examBeds: 0, electricCribs: 3, total: 5, notes: 'הלולים חשמליים' },
  { id: 'bed-24', num: 24, department: 'כללי', electricBeds: 1, examBeds: 0, electricCribs: 0, total: 1, notes: 'מיטה לכבדי משקל, ללא שיוך למחלקה' },
];

/* ==========================================================================
   6. INSPECTION FORM TEMPLATES (14 FORMS — CLEAN, NO HTML)
   ========================================================================== */

export const INSPECTION_FORMS: InspectionFormTemplate[] = [
  {
    id: 'us80',
    tabLabel: 'אולטרסוניק',
    title: 'ביקורת אמבטיות אולטרסוניק',
    frequency: 'quarterly',
    weekLabel: 'שבוע 2',
    columnHeader: 'סעיף בדיקה',
    items: [
      'תקינות כללית ושלמות המכשיר.',
      'תקינות מכסה, צירים ובוכנות גז.',
      'תקינות אטם המכסה.',
      'תקינות מפסק הבטיחות של המכסה.',
      'תקינות תא השטיפה ומסנן הניקוז.',
      'תקינות סל הכלים, מחברים וצינוריות שטיפה.',
      'בדיקת נזילות מים ודטרגנט.',
    ],
    notes: 'כיסוי: אספקה סטרילית — Tuttnauer מס׳ 1 (1809210KJ034), Tuttnauer מס׳ 2 (1809210EY023), Steelco מס׳ 3 (סידורי להשלמה).',
  },
  {
    id: 'bedpan',
    tabLabel: 'שטיפת סירים',
    title: 'ביקורת מכונות לשטיפת סירים',
    frequency: 'quarterly',
    weekLabel: 'שבוע 3',
    columnHeader: 'מחלקה / מיקום',
    splitColumns: true,
    compact: true,
    items: [
      'פסיכיאטריה', 'גריאטריה', 'פנימית א׳', 'פנימית ב׳', 'פנימית ג׳',
      'פנימית ד׳', 'נשים', 'יולדות', 'חדר לידה', 'טיפול נמרץ לב',
      'אורולוגיה', 'כירורגיה', 'אורתופדיה', 'ילדים', 'טיפול נמרץ ילדים',
      'טיפול נמרץ נשימתי', 'נוירולוגיה', 'התאוששות (חדר ניתוח)', 'מיון שוכבים', 'מרכז שיקום (קומה 1)',
    ],
    parameters: [
      'הפעלה ובדיקת תקינות כללית',
      'חיזוק חיבורים בצנרת מים למניעת נזילות',
      'בדיקת נזילות סבון',
      'בדיקת תקינות משאבת סבון',
    ],
  },
  {
    id: 'autoclave-m',
    tabLabel: 'אוטוקלבים חודשי',
    title: 'ביקורת אוטוקלבים ומחוללי קיטור',
    frequency: 'monthly',
    weekLabel: 'שבוע 4',
    columnHeader: 'מכשיר / מיקום',
    items: [
      'אספקה סטרילית – אוטוקלב 11',
      'אספקה סטרילית – אוטוקלב 12',
      'אספקה סטרילית – אוטוקלב 13',
    ],
    parameters: [
      'פריקת שסתום ביטחון (הרמת ידית למספר שניות)',
      'שימון צירים ופיני דלת',
      'בדיקת הזנות מים / קיטור / אוויר',
    ],
    notes: 'אוטוקלב חדר ניתוח (85L) ואוטוקלבי שיניים (T-Top / T-Edge) אינם בטיפול פנימי תקופתי.',
  },
  {
    id: 'autoclave-q',
    tabLabel: 'אוטוקלבים תלת־חודשי',
    title: 'ביקורת אוטוקלבים ומחוללי קיטור',
    frequency: 'quarterly',
    weekLabel: 'שבוע 4',
    columnHeader: 'מכשיר / מיקום',
    items: [
      'אספקה סטרילית – אוטוקלב 11',
      'אספקה סטרילית – אוטוקלב 12',
      'אספקה סטרילית – אוטוקלב 13',
    ],
    parameters: [
      'בדיקת חיבורי צנרת והידוק למניעת דליפות',
      'ניקוז מים וניקוי מסנני מים בקווי הצנרת (כאשר כבוי)',
    ],
  },
  {
    id: 'autoclave-y',
    tabLabel: 'אוטוקלבים שנתי',
    title: 'ביקורת אוטוקלבים ומחוללי קיטור',
    frequency: 'annual',
    weekLabel: 'שבוע 4',
    columnHeader: 'מכשיר / מיקום',
    items: [
      'אספקה סטרילית – אוטוקלב 11',
      'אספקה סטרילית – אוטוקלב 12',
      'אספקה סטרילית – אוטוקלב 13',
    ],
    parameters: [
      'החלפת פילטר אוויר (אספקה סטרילית)',
      'ניקוז מים ממחולל הקיטור וניקוי אלקטרודות',
      'ניקוי כימי ע״י חברת י. יניר (נובמבר — כולל אוטוקלב חדר ניתוח 85L)',
      'ניקוי מסנני עמודות מים (טרייטל)',
      'ולידציה שנתית (דצמבר — כולל 85L) ובודק מוסמך (דצמבר — אוטוקלבים ומחוללי קיטור)',
    ],
  },
  {
    id: 'food-terminals',
    tabLabel: 'טרמינלים לחימום אוכל',
    title: 'ביקורת טרמינלים לחימום אוכל',
    frequency: 'quarterly',
    weekLabel: 'שבוע 4',
    columnHeader: 'מחלקה',
    splitColumns: true,
    items: [
      'פנימית א׳', 'פנימית ב׳', 'פנימית ג׳', 'פנימית ד׳ (×2)',
      'פנימית ה׳', 'נוירולוגיה', 'גריאטריה', 'קרדיולוגיה',
      'עיניים', 'אורתופדיה', 'כירורגיה (×2)', 'אורולוגיה (×2)',
      'ילדים', 'מרכז שיקום',
    ],
    parameters: [
      'בדיקת תקינות חימום / קירור ותוכניות עבודה לפי שעות בפועל (בוקר/צהריים/ערב)',
      'שימון צירים וחיזוק ברגים',
      'בדיקת ידיות אחיזה, מנעולים ואטמים בטרמינל',
      'בדיקת הכנסת / הוצאת עגלה בטרמינל (עגלות עצמן בטיפול לפי קריאה בלבד)',
    ],
  },
  {
    id: 'compressors',
    tabLabel: 'מדחסי אוויר',
    title: 'ביקורת מדחסי אוויר טכני',
    frequency: 'monthly',
    weekLabel: 'שבוע 1',
    columnHeader: 'מיקום',
    items: [
      'מאגר 300/600 (×2)',
      'טקסטיל',
      'מרפאת שיניים בסיכון (×2)',
      'תחבורה',
    ],
    parameters: [
      'בדיקת חיבורי צנרת והידוק למניעת דליפות',
      'ניקוי צלעות מעבה ומסנן אוויר (אם קיים)',
      'בדיקת כניסה לעבודה / עצירה',
      'ניקוז מים ובדיקת ברזים',
      'רישום שעות עבודה / דחיסה בהערות (טיפול אוטומציה ירוחם 4000/8000 שע׳; בודק מוסמך כל 26 חודשים)',
    ],
  },
  {
    id: 'beds',
    tabLabel: 'מיטות חשמליות',
    title: 'ביקורת מיטות חשמליות ולולים',
    frequency: 'quarterly',
    weekLabel: 'שבוע 2',
    columnHeader: 'מחלקה',
    splitColumns: true,
    compact: true,
    derivedFromBeds: true,
    items: [], // נגזר אוטומטית דרך getBedsFormItems()
    parameters: [
      'הפעלה ותקינות כללית של המיטה / הלול החשמלי',
      'בדיקת תקינות גלגלים + מעצור',
      'בדיקת תקינות דפנות המיטה',
    ],
  },
  {
    id: 'miele-q',
    tabLabel: 'MIELE תלת־חודשי',
    title: 'ביקורת מכונות שטיפה MIELE',
    frequency: 'quarterly',
    weekLabel: 'שבוע 1',
    columnHeader: 'מדיח / מיקום',
    items: [
      'אספקה סטרילית – מדיח 1',
      'אספקה סטרילית – מדיח 2',
      'אספקה סטרילית – מדיח 3',
    ],
    parameters: [
      'בדיקה כללית (נזילות / רעשים / מכלי ביניים)',
      'בדיקת תקינות מחזורי שטיפה ודלתות',
    ],
    notes: 'ברבעון האחרון (דצמבר) הטיפול השנתי — החלפת מסנני מים — דורס את הביקורת הרבעונית.',
  },
  {
    id: 'miele-y',
    tabLabel: 'MIELE שנתי',
    title: 'ביקורת מכונות שטיפה MIELE (שנתי)',
    frequency: 'annual',
    weekLabel: 'שבוע 1 (דצמבר — פנימי) · שבוע 3 (ספטמבר — יגב)',
    columnHeader: 'מדיח / מיקום',
    items: [
      'אספקה סטרילית – מדיח 1',
      'אספקה סטרילית – מדיח 2',
      'אספקה סטרילית – מדיח 3',
    ],
    parameters: [
      'פנימי (דצמבר, שבוע 1): החלפת מסנני מים + בדיקה כללית (דורס את הרבעוני)',
      'חיצוני (ספטמבר, שבוע 3): טיפול מונע שנתי ע״י חברת יגב (לציין תאריך ביצוע בהערות)',
    ],
  },
  {
    id: 'pumps',
    tabLabel: 'משאבות מים חמים',
    title: 'ביקורת משאבות מים חמים',
    frequency: 'monthly',
    weekLabel: 'שבוע 1',
    columnHeader: 'מחלקה / מיקום',
    splitColumns: true,
    items: [
      'פסיכיאטריה', 'גריאטריה (ישנה)', 'פנימית ד׳ (×2)', 'פנימית ה׳',
      'נוירולוגיה', 'חדר ניתוח אשפוז יום (×2)', 'נשים',
      'יולדות (×3)', 'חדר לידה (×3)',
      'פגייה (ישנה)', 'פגייה (חדשה)',
      'ביה״ס לאחיות (×2)', 'מרפאות חוץ (×2)',
    ],
    parameters: [
      'בדיקת נזילות מים מהמשאבה',
      'שימון ברזים ופתיחה / סגירה בכניסה ויציאה',
      'בדיקת תקינות מנומטר',
      'ניקוי סנן בקו מים (אם קיים)',
    ],
    notes: '21 משאבות ב-13 מיקומים.',
  },
  {
    id: 'hoists',
    tabLabel: 'מנופי הרמת אדם',
    title: 'ביקורת מנופי הרמת אדם',
    frequency: 'monthly',
    weekLabel: 'שבועות 2–4',
    columnHeader: 'מחלקה / מיקום',
    splitColumns: true,
    items: [
      'פנימית א׳', 'פנימית ב׳', 'פנימית ג׳', 'פנימית ד׳',
      'פנימית ה׳', 'נוירולוגיה', 'גריאטריה', 'קרדיולוגיה',
      'עיניים', 'אורתופדיה', 'כירורגיה (1 רצפתי + 4 תקרתיים)',
      'ילדים', 'מרכז שיקום (4 ניידים + 2 תקרתיים)',
      'בריכת השיקום (הידראולי)',
    ],
    parameters: [
      'בדיקת תקינות המנוף למעלה / למטה ולצדדים',
      'בדיקת תקינות המטען',
      'בדיקת תקינות מפסק חירום',
      'מעקב בדיקת בטיחות שנתית ע״י בודק מוסמך (יוני)',
    ],
    notes: '23 מנופים ב-14 מיקומים.',
  },
  {
    id: 'kitchen',
    tabLabel: 'ציוד מטבח',
    title: 'ביקורת ציוד מטבח מרכזי',
    frequency: 'quarterly',
    weekLabel: 'שבוע 2',
    columnHeader: 'ציוד / אזור במטבח',
    splitColumns: true,
    items: [
      'סירי קיטור רגילים (×5)',
      'סירי קיטור חשמליים (×2)',
      'תנורים – בשרי (×3)',
      'תנורים – חלבי (×2)',
      'תנורים – קונדיטוריה (×2)',
      'מדיח תבניות – בשרי',
      'מדיח תבניות – חלבי',
      'מיקסרים HOBART (בשרי / חלבי / קונדיטוריה)',
      'מכונות לקילוף ירקות (×2)',
      'ג׳קוזי לשטיפת ירקות',
      'מכונות לקיצוץ ירקות (×6)',
      'מסוע פס חלוקת אוכל',
      'מסוע כלים דו־כיווני (בשרי / חלבי)',
    ],
    parameters: [
      'הפעלה ובדיקת תקינות כללית לכל מערכת',
      'בדיקת נזילות, מפסקי בטיחות וחיבורים',
      'מעקב בדיקת בטיחות שנתית לסירי קיטור ע״י בודק מוסמך (דצמבר)',
    ],
  },
  {
    id: 'dryers',
    tabLabel: 'ארונות ייבוש',
    title: 'ביקורת ארונות ייבוש Steelco',
    frequency: 'annual',
    weekLabel: 'שבוע 4 (יוני)',
    columnHeader: 'מכשיר / מיקום',
    items: [
      'אספקה סטרילית – ארון ייבוש Steelco מס׳ 1',
      'אספקה סטרילית – ארון ייבוש Steelco מס׳ 2',
    ],
    parameters: [
      'החלפת פילטר אוויר שנתי',
      'מעקב החלפת פילטר HEPA כל 5 שנים (תאריך החלפה אחרון להשלמה בהערות)',
    ],
  },
];

/* ==========================================================================
   7. MAINTENANCE SPECIFICATIONS (12 ACTIVE GROUPS; WARMING CARTS REACTIVE)
   ========================================================================== */

export const MAINTENANCE_SPECS: MaintenanceSpecGroup[] = [
  {
    id: 'spec-autoclaves',
    familyId: 'fam-autoclaves',
    name: 'אוטוקלבים ומחוללי קיטור',
    items: [
      { frequency: 'monthly', text: 'אספקה סטרילית (11/12/13) בלבד: פריקת שסתום הבטיחות, שימון צירים ופיני דלת, בדיקת הזנות מים / קיטור / אוויר.' },
      { frequency: 'quarterly', text: 'אספקה סטרילית (11/12/13) בלבד: ניקוי מסנני מים בקווי הצנרת (כאשר האוטוקלב כבוי), בדיקת חיבורי צנרת והידוק למניעת דליפות.' },
      { frequency: 'annual', text: 'אספקה סטרילית (11/12/13) בלבד: החלפת פילטר אוויר, ניקוז מים ממחולל הקיטור וניקוי אלקטרודות.' },
      { frequency: 'external', text: 'אספקה סטרילית (11/12/13) + חדר ניתוח (85L): ניקוי כימי שנתי ע״י י. יניר (נובמבר), ולידציה שנתית (דצמבר), ניקוי מסנני עמודות מים ע״י טרייטל (אספקה סטרילית, שנתי), ובדיקת בודק מוסמך (דצמבר — אוטוקלבים ומחוללי קיטור). אוטוקלבי שיניים מוחרגים.' },
    ],
  },
  {
    id: 'spec-miele',
    familyId: 'fam-miele',
    name: 'מכונות שטיפה MIELE',
    items: [
      { frequency: 'quarterly', text: 'שבוע 1 (מרץ, יוני, ספטמבר): בדיקה כללית (נזילות / רעשים / מכלי ביניים).' },
      { frequency: 'annual', text: 'שבוע 1 (דצמבר, דורס רבעוני): החלפת מסנני מים פנימית ובדיקה כללית.' },
      { frequency: 'external', text: 'שבוע 3 (ספטמבר): טיפול מונע שנתי חיצוני ע״י חברת יגב.' },
    ],
  },
  {
    id: 'spec-ultrasonic',
    familyId: 'fam-ultrasonic',
    name: 'אמבטיות אולטרסוניק',
    items: [
      { frequency: 'quarterly', text: 'שבוע 2 (מרץ, יוני, ספטמבר, דצמבר): תקינות כללית ושלמות המכשיר, מכסה/צירים/בוכנות גז, אטם מכסה, מפסק בטיחות, תא שטיפה ומסנן ניקוז, סל כלים וצינוריות שטיפה, בדיקת נזילות מים ודטרגנט.' },
    ],
  },
  {
    id: 'spec-dryers',
    familyId: 'fam-dryers',
    name: 'ארונות ייבוש (Steelco)',
    items: [
      { frequency: 'annual', text: 'החלפת פילטר אוויר (יוני, שבוע 4); החלפת פילטר HEPA כל 5 שנים (תאריך אחרון להשלמה).' },
    ],
  },
  {
    id: 'spec-bedpan',
    familyId: 'fam-bedpan',
    name: 'שוטפי סירים',
    items: [
      { frequency: 'quarterly', text: 'הפעלה ובדיקת תקינות, חיזוק חיבורים בצנרת מים למניעת נזילות, בדיקת נזילות סבון ותקינות משאבת סבון.' },
    ],
  },
  {
    id: 'spec-pumps',
    familyId: 'fam-pumps',
    name: 'משאבות מים חמים',
    items: [
      { frequency: 'monthly', text: 'בדיקת נזילות מים מהמשאבה, שמן סיכה על הברזים, סגירה/פתיחה של ברזים לפני ואחרי המשאבה, בדיקת תקינות מנומטר וניקוי סנן בקו מים (אם קיים).' },
    ],
  },
  {
    id: 'spec-compressors',
    familyId: 'fam-compressors',
    name: 'מדחסי אוויר טכני',
    items: [
      { frequency: 'monthly', text: 'בדיקת חיבורי צנרת והידוק למניעת דליפות, ניקוי צלעות מעבה ומסנן אוויר (אם קיים), בדיקת כניסה לעבודה/עצירה, ניקוז מים וברזים, רישום שעות עבודה/דחיסה.' },
      { frequency: 'external', text: 'טיפול כל 4000/8000 שעות עבודה ע״י אוטומציה ירוחם; בדיקת בטיחות מכלי לחץ כלליים ע״י בודק מוסמך כל 26 חודשים (להשלמה).' },
    ],
  },
  {
    id: 'spec-food-terminals',
    familyId: 'fam-food-terminals',
    name: 'טרמינלים לחימום אוכל',
    items: [
      { frequency: 'quarterly', text: 'בדיקת תקינות חימום/קירור, התאמת תוכניות עבודה לפי שעות בפועל (בוקר/צהריים/ערב), שימון צירים, בדיקת ידיות/מנעולים/אטמים והכנסת/הוצאת עגלה. (עגלות חימום עצמן מטופלות לפי קריאה בלבד.)' },
    ],
  },
  {
    id: 'spec-beds',
    familyId: 'fam-beds',
    name: 'מיטות חשמליות ולולים',
    items: [
      { frequency: 'quarterly', text: 'בדיקת תקינות דפנות המיטה, בדיקת תקינות גלגלים + מעצור, הפעלה ובדיקת תקינות כללית (518 יח׳ ב-24 מחלקות).' },
    ],
  },
  {
    id: 'spec-hoists',
    familyId: 'fam-hoists',
    name: 'מנופי הרמת אדם',
    items: [
      { frequency: 'monthly', text: 'בדיקת תקינות המנוף למעלה/למטה ולצדדים, בדיקת תקינות המטען, בדיקת תקינות מפסק חירום (23 מנופים ב-14 מיקומים).' },
      { frequency: 'external', text: 'בדיקת בטיחות ע״י בודק מוסמך כל 12 חודשים (יוני).' },
    ],
  },
  {
    id: 'spec-kitchen',
    familyId: 'fam-kitchen',
    name: 'ציוד מטבח מרכזי',
    items: [
      { frequency: 'quarterly', text: 'בדיקת תקינות למיקסרים, תנורים, מדיח כלים/תבניות חלבי ובשרי, מסוע חלבי, מסוע פס חלוקה, מכונות קיצוץ/קילוף ושטיפת ירקות וסירי קיטור.' },
      { frequency: 'external', text: 'בדיקת בטיחות שנתית לסירי קיטור ע״י בודק מוסמך (דצמבר).' },
    ],
  },
  {
    id: 'spec-elevators',
    familyId: 'fam-elevators',
    name: 'מעליות',
    items: [
      { frequency: 'external', text: 'בדיקת בטיחות חצי־שנתית ע״י בודק מוסמך (פברואר ואוגוסט — 30 מעליות).' },
    ],
  },
];

/* ==========================================================================
   8. UNIFIED SCHEDULE RULES (DERIVES BOTH CALENDAR & QUARTERS MATRIX)
   ========================================================================== */

export const SCHEDULE_RULES: ScheduleRule[] = [
  /* --- אוויר טכני ומים (שבוע 1) --- */
  {
    id: 'rule-pumps-m',
    title: 'משאבות מים חמים',
    familyId: 'fam-pumps',
    frequency: 'monthly',
    overrideGroup: 'pumps',
    months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 1,
    scopeSummary: 'שבוע 1 · 21 משאבות ב-13 מיקומים',
    formId: 'pumps',
    specId: 'spec-pumps',
  },
  {
    id: 'rule-compressors-m',
    title: 'מדחסי אוויר טכני',
    familyId: 'fam-compressors',
    frequency: 'monthly',
    overrideGroup: 'compressors',
    months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 1,
    scopeSummary: 'שבוע 1 · 6 מדחסים ב-4 מיקומים',
    formId: 'compressors',
    specId: 'spec-compressors',
  },

  /* --- אספקה סטרילית: שבועות 1–4 מדורגים --- */
  {
    id: 'rule-miele-q',
    title: 'מכונות שטיפה MIELE (פנימי)',
    familyId: 'fam-miele',
    frequency: 'quarterly',
    overrideGroup: 'miele-internal',
    months: [3, 6, 9, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 1,
    scopeSummary: 'שבוע 1 · אספקה סטרילית (מדיחים 1–3)',
    formId: 'miele-q',
    specId: 'spec-miele',
    assetIds: ['inv-005'],
  },
  {
    id: 'rule-miele-y-internal',
    title: 'מכונות שטיפה MIELE – החלפת מסנני מים (פנימי)',
    familyId: 'fam-miele',
    frequency: 'annual',
    overrideGroup: 'miele-internal', // דורס את rule-miele-q בדצמבר!
    months: [12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 1,
    scopeSummary: 'שבוע 1 · אספקה סטרילית (מדיחים 1–3)',
    formId: 'miele-y',
    specId: 'spec-miele',
    assetIds: ['inv-005'],
  },
  {
    id: 'rule-ultrasonic-q',
    title: 'אמבטיות אולטרסוניק',
    familyId: 'fam-ultrasonic',
    frequency: 'quarterly',
    overrideGroup: 'ultrasonic',
    months: [3, 6, 9, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 2,
    scopeSummary: 'שבוע 2 · אספקה סטרילית (3 יח׳)',
    formId: 'us80',
    specId: 'spec-ultrasonic',
    assetIds: ['inv-011'],
  },
  {
    id: 'rule-miele-y-ext',
    title: 'מכונות שטיפה MIELE – טיפול שנתי חברת יגב',
    familyId: 'fam-miele',
    frequency: 'external',
    months: [9],
    scheduleMode: 'fixed_week',
    weekOfMonth: 3,
    scopeSummary: 'שבוע 3 · טיפול מונע שנתי חיצוני (מדיחים 1–3)',
    formId: 'miele-y',
    specId: 'spec-miele',
    assetIds: ['inv-005'],
    vendorId: 'v-yagev',
  },
  {
    id: 'rule-autoclaves-m',
    title: 'אוטוקלבים ומחוללי קיטור (11/12/13)',
    familyId: 'fam-autoclaves',
    frequency: 'monthly',
    overrideGroup: 'autoclaves-cssd',
    months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 4,
    scopeSummary: 'שבוע 4 · אספקה סטרילית (11/12/13)',
    formId: 'autoclave-m',
    specId: 'spec-autoclaves',
    assetIds: ['inv-001'],
  },
  {
    id: 'rule-autoclaves-q',
    title: 'אוטוקלבים ומחוללי קיטור (11/12/13)',
    familyId: 'fam-autoclaves',
    frequency: 'quarterly',
    overrideGroup: 'autoclaves-cssd', // דורס חודשי במרץ/יוני/ספט׳
    months: [3, 6, 9],
    scheduleMode: 'fixed_week',
    weekOfMonth: 4,
    scopeSummary: 'שבוע 4 · אספקה סטרילית (11/12/13)',
    formId: 'autoclave-q',
    specId: 'spec-autoclaves',
    assetIds: ['inv-001'],
  },
  {
    id: 'rule-autoclaves-y',
    title: 'אוטוקלבים ומחוללי קיטור (11/12/13)',
    familyId: 'fam-autoclaves',
    frequency: 'annual',
    overrideGroup: 'autoclaves-cssd', // דורס חודשי ביולי
    months: [7],
    scheduleMode: 'fixed_week',
    weekOfMonth: 4,
    scopeSummary: 'שבוע 4 · טיפול שנתי פנימי (11/12/13)',
    formId: 'autoclave-y',
    specId: 'spec-autoclaves',
    assetIds: ['inv-001'],
  },
  {
    id: 'rule-autoclaves-chem',
    title: 'ניקוי כימי אוטוקלבים (11/12/13 + חדר ניתוח 85L)',
    familyId: 'fam-autoclaves',
    frequency: 'external',
    months: [11],
    scheduleMode: 'month_window',
    coordinationStatus: 'pending_coordination',
    scopeSummary: 'במהלך נובמבר · חברת י. יניר (לתיאום מועד מדויק)',
    formId: 'autoclave-y',
    specId: 'spec-autoclaves',
    assetIds: ['inv-001', 'inv-002'],
    vendorId: 'v-yanir',
  },
  {
    id: 'rule-autoclaves-validation',
    title: 'ולידציה שנתית אוטוקלבים (11/12/13 + חדר ניתוח 85L)',
    familyId: 'fam-autoclaves',
    frequency: 'external',
    months: [12],
    scheduleMode: 'month_window',
    coordinationStatus: 'pending_coordination',
    scopeSummary: 'במהלך דצמבר · לתיאום מועד מדויק',
    formId: 'autoclave-y',
    specId: 'spec-autoclaves',
    assetIds: ['inv-001', 'inv-002'],
  },
  {
    id: 'rule-steam-inspector-dec',
    title: 'בודק מוסמך – אוטוקלבים, מחוללי קיטור וסירי קיטור במטבח',
    familyId: 'fam-autoclaves',
    frequency: 'external',
    months: [12],
    scheduleMode: 'month_window',
    coordinationStatus: 'pending_coordination',
    scopeSummary: 'במהלך דצמבר · אוטוקלבים 11/12/13 + 85L, מחוללי קיטור, וסירי קיטור במטבח (7)',
    formId: null,
    specId: 'spec-autoclaves',
    assetIds: ['inv-001', 'inv-002', 'inv-115', 'inv-116'],
    notes: 'ללא מכלי לחץ כלליים (מדחסי אוויר מנוהלים בנפרד לפי מחזור 26 חודשים).',
  },
  {
    id: 'rule-dryers-y',
    title: 'ארונות ייבוש Steelco',
    familyId: 'fam-dryers',
    frequency: 'annual',
    months: [6],
    scheduleMode: 'fixed_week',
    weekOfMonth: 4,
    scopeSummary: 'שבוע 4 · החלפת פילטר אוויר שנתי (2 ארונות)',
    formId: 'dryers',
    specId: 'spec-dryers',
    assetIds: ['inv-009'],
  },

  /* --- מחלקות, מטבח, מיטות ומנופים --- */
  {
    id: 'rule-kitchen-q',
    title: 'ציוד מטבח מרכזי',
    familyId: 'fam-kitchen',
    frequency: 'quarterly',
    months: [3, 6, 9, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 2,
    scopeSummary: 'שבוע 2 · מטבח מרכזי (30 יח׳)',
    formId: 'kitchen',
    specId: 'spec-kitchen',
  },
  {
    id: 'rule-beds-q',
    title: 'מיטות חשמליות ולולים',
    familyId: 'fam-beds',
    frequency: 'quarterly',
    months: [3, 6, 9, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 2,
    scopeSummary: 'שבוע 2 · 518 יח׳ ב-24 מחלקות',
    formId: 'beds',
    specId: 'spec-beds',
  },
  {
    id: 'rule-bedpan-q',
    title: 'שוטפי סירים',
    familyId: 'fam-bedpan',
    frequency: 'quarterly',
    months: [3, 6, 9, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 3,
    scopeSummary: 'שבוע 3 · 20 מחלקות',
    formId: 'bedpan',
    specId: 'spec-bedpan',
  },
  {
    id: 'rule-food-terminals-q',
    title: 'טרמינלים לחימום אוכל',
    familyId: 'fam-food-terminals',
    frequency: 'quarterly',
    months: [3, 6, 9, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 4,
    scopeSummary: 'שבוע 4 · 17 טרמינלים ב-14 מחלקות (עגלות חימום ללא טיפול מתוזמן)',
    formId: 'food-terminals',
    specId: 'spec-food-terminals',
  },

  /* --- מנופי הרמת אדם (פריסת שבועות לפי המקור) --- */
  {
    id: 'rule-hoists-w2',
    title: 'מנופי הרמת אדם',
    familyId: 'fam-hoists',
    frequency: 'monthly',
    overrideGroup: 'hoists',
    months: [3, 4, 5, 6, 7, 8],
    scheduleMode: 'fixed_week',
    weekOfMonth: 2,
    scopeSummary: 'שבוע 2 · 23 מנופים ב-14 מיקומים',
    formId: 'hoists',
    specId: 'spec-hoists',
  },
  {
    id: 'rule-hoists-w3',
    title: 'מנופי הרמת אדם',
    familyId: 'fam-hoists',
    frequency: 'monthly',
    overrideGroup: 'hoists',
    months: [1],
    scheduleMode: 'fixed_week',
    weekOfMonth: 3,
    scopeSummary: 'שבוע 3 · 23 מנופים ב-14 מיקומים',
    formId: 'hoists',
    specId: 'spec-hoists',
  },
  {
    id: 'rule-hoists-w4',
    title: 'מנופי הרמת אדם',
    familyId: 'fam-hoists',
    frequency: 'monthly',
    overrideGroup: 'hoists',
    months: [2, 9, 10, 11, 12],
    scheduleMode: 'fixed_week',
    weekOfMonth: 4,
    scopeSummary: 'שבוע 4 · 23 מנופים ב-14 מיקומים',
    formId: 'hoists',
    specId: 'spec-hoists',
  },
  {
    id: 'rule-hoists-inspector',
    title: 'מנופי הרמת אדם – בודק מוסמך',
    familyId: 'fam-hoists',
    frequency: 'external',
    months: [6],
    scheduleMode: 'month_window',
    coordinationStatus: 'pending_coordination',
    scopeSummary: 'במהלך יוני · בדיקת בטיחות שנתית (23 מנופים ב-14 מיקומים)',
    formId: 'hoists',
    specId: 'spec-hoists',
  },

  /* --- מעליות (בודק מוסמך בלבד, ללא ביקורת טכנאי חודשית) --- */
  {
    id: 'rule-elevators-inspector',
    title: 'מעליות – בדיקת בטיחות בודק מוסמך',
    familyId: 'fam-elevators',
    frequency: 'external',
    months: [2, 8],
    scheduleMode: 'month_window',
    coordinationStatus: 'pending_coordination',
    scopeSummary: 'חצי־שנתי · 30 מעליות בכל המבנים (לתיאום מועד מדויק)',
    formId: null,
    specId: 'spec-elevators',
  },
];

/* ==========================================================================
   9. DERIVED HELPERS (ZERO DUPLICATION)
   ========================================================================== */

function getNthWeekdayOfMonth(year: number, month1To12: number, targetDow: number, n: number): number {
  const monthIdx = month1To12 - 1;
  const firstDow = new Date(year, monthIdx, 1).getDay();
  const firstOcc = 1 + ((targetDow - firstDow + 7) % 7);
  const day = firstOcc + (n - 1) * 7;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  return Math.min(day, daysInMonth);
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

/**
 * מייצר את רשימת הפריטים לטופס מיטות חשמליות ולולים ישירות מתוך BEDS_BY_DEPARTMENT
 */
export function getBedsFormItems(): string[] {
  return BEDS_BY_DEPARTMENT.map((b) => {
    const parts: string[] = [];
    if (b.electricBeds > 0) parts.push(`${b.electricBeds} מיטות`);
    if (b.examBeds > 0) parts.push(`${b.examBeds} בדיקה`);
    if (b.electricCribs > 0) parts.push(`${b.electricCribs} לולים`);
    return `${b.department} (${parts.join(', ')})`;
  });
}

/**
 * מייצר את כל אירועי השנה מתוך SCHEDULE_RULES כולל הפעלת כלל הדריסה:
 * annual (3) > quarterly (2) > monthly (1) — ואירועי external רצים במקביל.
 */
export function getYearSchedule(year: number = ORGANIZATION.baselineYear): ResolvedCalendarEvent[] {
  const events: ResolvedCalendarEvent[] = [];

  for (let month = 1; month <= 12; month++) {
    const activeInMonth = SCHEDULE_RULES.filter((r) => r.months.includes(month));

    // חישוב עדיפות הדריסה הגבוהה ביותר לכל overrideGroup באותו חודש
    const highestPriorityByGroup = new Map<string, number>();
    for (const rule of activeInMonth) {
      if (!rule.overrideGroup || rule.frequency === 'external') continue;
      const prio = FREQUENCY_META[rule.frequency].overridePriority;
      const cur = highestPriorityByGroup.get(rule.overrideGroup) ?? 0;
      if (prio > cur) highestPriorityByGroup.set(rule.overrideGroup, prio);
    }

    const quarter = (Math.ceil(month / 3) as 1 | 2 | 3 | 4);

    for (const rule of activeInMonth) {
      if (rule.overrideGroup && rule.frequency !== 'external') {
        const winner = highestPriorityByGroup.get(rule.overrideGroup) ?? 0;
        if (FREQUENCY_META[rule.frequency].overridePriority < winner) {
          continue; // נדרס ע״י תדירות גבוהה יותר (שנתי > רבעוני > חודשי)
        }
      }

      let dayOfMonth: number | null = null;
      let dateIso: string | null = null;
      let status: ScheduleCoordinationStatus = rule.coordinationStatus ?? 'scheduled';

      if (rule.scheduleMode === 'fixed_week' && rule.weekOfMonth) {
        dayOfMonth = getNthWeekdayOfMonth(year, month, 1, rule.weekOfMonth); // שני של אותו שבוע
        dateIso = `${year}-${pad2(month)}-${pad2(dayOfMonth)}`;
        status = 'scheduled';
      } else if (rule.scheduleMode === 'exact_date' && rule.exactDate) {
        const [y, m, d] = rule.exactDate.split('-').map(Number);
        if (y === year && m === month) {
          dayOfMonth = d;
          dateIso = rule.exactDate;
          status = 'scheduled';
        }
      }

      events.push({
        ruleId: rule.id,
        title: rule.title,
        familyId: rule.familyId,
        frequency: rule.frequency,
        scheduleMode: rule.scheduleMode,
        year,
        month,
        quarter,
        weekOfMonth: rule.weekOfMonth,
        dayOfMonth,
        dateIso,
        coordinationStatus: status,
        scopeSummary: rule.scopeSummary,
        formId: rule.formId,
        specId: rule.specId,
        notes: rule.notes,
      });
    }
  }

  return events;
}

/**
 * סיכומי KPI מחושבים דינמית — ללא מספרים מקודדים קשיח
 */
export function getInventorySummary() {
  const equipmentUnits = INVENTORY_ASSETS.reduce((s, a) => s + a.quantity, 0);
  const warmingCartsUnits = INVENTORY_ASSETS
    .filter((a) => a.familyId === 'fam-warming-carts')
    .reduce((s, a) => s + a.quantity, 0);
  const scheduledUnits = INVENTORY_ASSETS
    .filter((a) => a.maintenanceMode === 'scheduled')
    .reduce((s, a) => s + a.quantity, 0);
  const externalOnlyUnits = INVENTORY_ASSETS
    .filter((a) => a.maintenanceMode === 'external_only')
    .reduce((s, a) => s + a.quantity, 0);
  const reactiveUnits = INVENTORY_ASSETS
    .filter((a) => a.maintenanceMode === 'reactive')
    .reduce((s, a) => s + a.quantity, 0);
  const excludedUnits = INVENTORY_ASSETS
    .filter((a) => a.maintenanceMode === 'excluded')
    .reduce((s, a) => s + a.quantity, 0);

  const electricBeds = BEDS_BY_DEPARTMENT.reduce((s, b) => s + b.electricBeds, 0);
  const examBeds = BEDS_BY_DEPARTMENT.reduce((s, b) => s + b.examBeds, 0);
  const electricCribs = BEDS_BY_DEPARTMENT.reduce((s, b) => s + b.electricCribs, 0);
  const totalBedsAndCribs = BEDS_BY_DEPARTMENT.reduce((s, b) => s + b.total, 0);

  const sterileAssets = INVENTORY_ASSETS.filter((a) => a.domainId === 'dom-sterile');
  const sterileTotalUnits = sterileAssets.reduce((s, a) => s + a.quantity, 0);
  const sterileSerializedUnits = sterileAssets.reduce(
    (s, a) => s + a.serialNumbers.filter((sn) => sn !== null && sn.trim() !== '').length,
    0,
  );
  const integratedSteamGeneratorsCount = INVENTORY_ASSETS.reduce(
    (s, a) => s + (a.integratedSteamGenerators?.length ?? 0),
    0,
  );

  return {
    equipmentRecords: INVENTORY_ASSETS.length,
    equipmentUnits,
    warmingCartsUnits,
    scheduledUnits,
    externalOnlyUnits,
    reactiveUnits,
    excludedUnits,
    bedsDepartments: BEDS_BY_DEPARTMENT.length,
    electricBeds,
    examBeds,
    electricCribs,
    totalBedsAndCribs,
    grandTotalUnits: equipmentUnits + totalBedsAndCribs,
    sterileTotalUnits,
    sterileSerializedUnits,
    integratedSteamGeneratorsCount,
    totalForms: INSPECTION_FORMS.length,
    totalSpecs: MAINTENANCE_SPECS.length,
    totalVendors: EXTERNAL_VENDORS.length,
  };
}
