import type {MaintenanceSpecFrequency} from './maintenanceSpecs';

export type QuarterId = 'q1' | 'q2' | 'q3' | 'q4';

export interface AnnualPlanItem {
  readonly label: string;
  readonly frequency: MaintenanceSpecFrequency;
}

export interface AnnualPlanRow {
  readonly groupId: string;
  readonly order: number;
  readonly groupName: string;
  readonly searchKeyword: string;
  readonly months: readonly [
    readonly AnnualPlanItem[],
    readonly AnnualPlanItem[],
    readonly AnnualPlanItem[],
  ];
}

export interface AnnualQuarterPlan {
  readonly id: QuarterId;
  readonly shortLabel: string;
  readonly tabLabel: string;
  readonly title: string;
  readonly monthNames: readonly [string, string, string];
  readonly monthIndices: readonly [number, number, number];
  readonly rows: readonly AnnualPlanRow[];
}

export const ANNUAL_QUARTER_PLANS: readonly AnnualQuarterPlan[] = [
  {
    id: 'q1',
    shortLabel: 'Q1',
    tabLabel: 'ינואר – מרץ (Q1)',
    title: 'תוכנית טיפולים ותחזוקה — רבעון 1 (ינואר – מרץ)',
    monthNames: ['ינואר', 'פברואר', 'מרץ'],
    monthIndices: [0, 1, 2],
    rows: [
      {
        groupId: 'autoclaves',
        order: 1,
        groupName: 'אוטוקלבים',
        searchKeyword: 'אוטוקלב',
        months: [
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}],
        ],
      },
      {
        groupId: 'miele-washers',
        order: 2,
        groupName: 'מכונות שטיפה MIELE',
        searchKeyword: 'Miele',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'drying-cabinets',
        order: 3,
        groupName: 'ארונות ייבוש',
        searchKeyword: 'ייבוש',
        months: [[], [], []],
      },
      {
        groupId: 'bedpan-washers',
        order: 4,
        groupName: 'שוטפי סירים',
        searchKeyword: 'שוטפי סירים',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'central-kitchen',
        order: 5,
        groupName: 'ציוד מטבח',
        searchKeyword: 'מטבח',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'heating-carts',
        order: 6,
        groupName: 'עגלות חימום',
        searchKeyword: 'עגלות',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'food-terminals',
        order: 7,
        groupName: 'טרמינלים',
        searchKeyword: 'טרמינל',
        months: [[], [], [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'hot-water-pumps',
        order: 8,
        groupName: 'משאבות מים חמים',
        searchKeyword: 'משאב',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'air-compressors',
        order: 9,
        groupName: 'מדחסי אוויר',
        searchKeyword: 'מדחס',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'electric-beds',
        order: 10,
        groupName: 'מיטות חשמליות',
        searchKeyword: 'מיטות',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'patient-hoists',
        order: 11,
        groupName: 'מנופי הרמת אדם',
        searchKeyword: 'מנופ',
        months: [
          [{label: 'שבוע 3 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 2 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'elevators',
        order: 12,
        groupName: 'מעליות',
        searchKeyword: 'מעלית',
        months: [[], [{label: 'בדיקת בטיחות · בודק מוסמך', frequency: 'external'}], []],
      },
    ],
  },
  {
    id: 'q2',
    shortLabel: 'Q2',
    tabLabel: 'אפריל – יוני (Q2)',
    title: 'תוכנית טיפולים ותחזוקה — רבעון 2 (אפריל – יוני)',
    monthNames: ['אפריל', 'מאי', 'יוני'],
    monthIndices: [3, 4, 5],
    rows: [
      {
        groupId: 'autoclaves',
        order: 1,
        groupName: 'אוטוקלבים',
        searchKeyword: 'אוטוקלב',
        months: [
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}],
        ],
      },
      {
        groupId: 'miele-washers',
        order: 2,
        groupName: 'מכונות שטיפה MIELE',
        searchKeyword: 'Miele',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'drying-cabinets',
        order: 3,
        groupName: 'ארונות ייבוש',
        searchKeyword: 'ייבוש',
        months: [[], [], [{label: 'שבוע 4 · שנתי', frequency: 'annual'}]],
      },
      {
        groupId: 'bedpan-washers',
        order: 4,
        groupName: 'שוטפי סירים',
        searchKeyword: 'שוטפי סירים',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'central-kitchen',
        order: 5,
        groupName: 'ציוד מטבח',
        searchKeyword: 'מטבח',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'heating-carts',
        order: 6,
        groupName: 'עגלות חימום',
        searchKeyword: 'עגלות',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'food-terminals',
        order: 7,
        groupName: 'טרמינלים',
        searchKeyword: 'טרמינל',
        months: [[], [], [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'hot-water-pumps',
        order: 8,
        groupName: 'משאבות מים חמים',
        searchKeyword: 'משאב',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'air-compressors',
        order: 9,
        groupName: 'מדחסי אוויר',
        searchKeyword: 'מדחס',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'electric-beds',
        order: 10,
        groupName: 'מיטות חשמליות',
        searchKeyword: 'מיטות',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'patient-hoists',
        order: 11,
        groupName: 'מנופי הרמת אדם',
        searchKeyword: 'מנופ',
        months: [
          [{label: 'שבוע 2 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 2 · חודשי', frequency: 'monthly'}],
          [
            {label: 'שבוע 2 · חודשי', frequency: 'monthly'},
            {label: 'שבוע 2 · בודק מוסמך', frequency: 'external'},
          ],
        ],
      },
      {
        groupId: 'elevators',
        order: 12,
        groupName: 'מעליות',
        searchKeyword: 'מעלית',
        months: [[], [], []],
      },
    ],
  },
  {
    id: 'q3',
    shortLabel: 'Q3',
    tabLabel: 'יולי – ספטמבר (Q3)',
    title: 'תוכנית טיפולים ותחזוקה — רבעון 3 (יולי – ספטמבר)',
    monthNames: ['יולי', 'אוגוסט', 'ספטמבר'],
    monthIndices: [6, 7, 8],
    rows: [
      {
        groupId: 'autoclaves',
        order: 1,
        groupName: 'אוטוקלבים',
        searchKeyword: 'אוטוקלב',
        months: [
          [{label: 'שבוע 4 · שנתי', frequency: 'annual'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}],
        ],
      },
      {
        groupId: 'miele-washers',
        order: 2,
        groupName: 'מכונות שטיפה MIELE',
        searchKeyword: 'Miele',
        months: [[], [], [{label: 'שבוע 2 · שנתי חברת יגב', frequency: 'external'}]],
      },
      {
        groupId: 'drying-cabinets',
        order: 3,
        groupName: 'ארונות ייבוש',
        searchKeyword: 'ייבוש',
        months: [[], [], []],
      },
      {
        groupId: 'bedpan-washers',
        order: 4,
        groupName: 'שוטפי סירים',
        searchKeyword: 'שוטפי סירים',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'central-kitchen',
        order: 5,
        groupName: 'ציוד מטבח',
        searchKeyword: 'מטבח',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'heating-carts',
        order: 6,
        groupName: 'עגלות חימום',
        searchKeyword: 'עגלות',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'food-terminals',
        order: 7,
        groupName: 'טרמינלים',
        searchKeyword: 'טרמינל',
        months: [[], [], [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'hot-water-pumps',
        order: 8,
        groupName: 'משאבות מים חמים',
        searchKeyword: 'משאב',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'air-compressors',
        order: 9,
        groupName: 'מדחסי אוויר',
        searchKeyword: 'מדחס',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'electric-beds',
        order: 10,
        groupName: 'מיטות חשמליות',
        searchKeyword: 'מיטות',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'patient-hoists',
        order: 11,
        groupName: 'מנופי הרמת אדם',
        searchKeyword: 'מנופ',
        months: [
          [{label: 'שבוע 2 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 2 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'elevators',
        order: 12,
        groupName: 'מעליות',
        searchKeyword: 'מעלית',
        months: [[], [{label: 'בדיקת בטיחות · בודק מוסמך', frequency: 'external'}], []],
      },
    ],
  },
  {
    id: 'q4',
    shortLabel: 'Q4',
    tabLabel: 'אוקטובר – דצמבר (Q4)',
    title: 'תוכנית טיפולים ותחזוקה — רבעון 4 (אוקטובר – דצמבר)',
    monthNames: ['אוקטובר', 'נובמבר', 'דצמבר'],
    monthIndices: [9, 10, 11],
    rows: [
      {
        groupId: 'autoclaves',
        order: 1,
        groupName: 'אוטוקלבים',
        searchKeyword: 'אוטוקלב',
        months: [
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [
            {label: 'שבוע 1–3 · ניקוי כימי 11/12/13 (יניר)', frequency: 'external'},
            {label: 'שבוע 4 · חודשי', frequency: 'monthly'},
          ],
          [
            {label: 'שבוע 1–3 · ולידציה 11/12/13', frequency: 'external'},
            {label: 'שבוע 4 · חודשי', frequency: 'monthly'},
          ],
        ],
      },
      {
        groupId: 'miele-washers',
        order: 2,
        groupName: 'מכונות שטיפה MIELE',
        searchKeyword: 'Miele',
        months: [
          [],
          [],
          [
            {label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'},
            {label: 'שבוע 3 · החלפת מסנני מים', frequency: 'quarterly'},
          ],
        ],
      },
      {
        groupId: 'drying-cabinets',
        order: 3,
        groupName: 'ארונות ייבוש',
        searchKeyword: 'ייבוש',
        months: [[], [], []],
      },
      {
        groupId: 'bedpan-washers',
        order: 4,
        groupName: 'שוטפי סירים',
        searchKeyword: 'שוטפי סירים',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'central-kitchen',
        order: 5,
        groupName: 'ציוד מטבח',
        searchKeyword: 'מטבח',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'heating-carts',
        order: 6,
        groupName: 'עגלות חימום',
        searchKeyword: 'עגלות',
        months: [[], [], [{label: 'שבוע 3 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'food-terminals',
        order: 7,
        groupName: 'טרמינלים',
        searchKeyword: 'טרמינל',
        months: [[], [], [{label: 'שבוע 4 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'hot-water-pumps',
        order: 8,
        groupName: 'משאבות מים חמים',
        searchKeyword: 'משאב',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'air-compressors',
        order: 9,
        groupName: 'מדחסי אוויר',
        searchKeyword: 'מדחס',
        months: [
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 1 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'electric-beds',
        order: 10,
        groupName: 'מיטות חשמליות',
        searchKeyword: 'מיטות',
        months: [[], [], [{label: 'שבוע 2 · תלת־חודשי', frequency: 'quarterly'}]],
      },
      {
        groupId: 'patient-hoists',
        order: 11,
        groupName: 'מנופי הרמת אדם',
        searchKeyword: 'מנופ',
        months: [
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
          [{label: 'שבוע 4 · חודשי', frequency: 'monthly'}],
        ],
      },
      {
        groupId: 'elevators',
        order: 12,
        groupName: 'מעליות',
        searchKeyword: 'מעלית',
        months: [[], [], []],
      },
    ],
  },
];
