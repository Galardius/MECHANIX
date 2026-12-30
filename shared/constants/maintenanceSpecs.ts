export type MaintenanceSpecFrequency = 'monthly' | 'quarterly' | 'annual' | 'external';

export interface MaintenanceSpecDuty {
  readonly frequency: MaintenanceSpecFrequency;
  readonly text: string;
}

export interface MaintenanceSpecGroup {
  readonly id: string;
  readonly order: number;
  readonly name: string;
  readonly domain: string;
  readonly searchKeyword: string;
  readonly duties: readonly MaintenanceSpecDuty[];
}

export const MAINTENANCE_SPEC_FREQUENCY_LABELS: Record<MaintenanceSpecFrequency, string> = {
  monthly: 'חודשי',
  quarterly: 'תלת־חודשי',
  annual: 'שנתי',
  external: 'חיצוני',
};

export const MAINTENANCE_SPEC_FREQUENCY_ORDER: readonly MaintenanceSpecFrequency[] = [
  'monthly',
  'quarterly',
  'annual',
  'external',
];

export const MAINTENANCE_SPECS: readonly MaintenanceSpecGroup[] = [
  {
    id: 'autoclaves',
    order: 1,
    name: 'אוטוקלבים ומחוללי קיטור',
    domain: 'עיקור ושטיפה',
    searchKeyword: 'אוטוקלב',
    duties: [
      {
        frequency: 'monthly',
        text: 'פריקת שסתום הבטיחות (הרמת ידית כלפי מעלה מספר שניות), שימון צירים ופיני דלת, בדיקת הזנות מים / קיטור / אוויר.',
      },
      {
        frequency: 'quarterly',
        text: 'ניקוי מסנני מים בקווי הצנרת (כאשר האוטוקלב כבוי), בדיקת חיבורי צנרת והידוק למניעת דליפות.',
      },
      {
        frequency: 'annual',
        text: 'החלפת פילטר אוויר (אספקה סטרילית וחדר ניתוח), ניקוז מים ממחולל הקיטור וניקוי אלקטרודות.',
      },
      {
        frequency: 'external',
        text: 'ולידציה כל 12 חודשים (דצמבר), ניקוי כימי כל 12 חודשים ע״י חברת י. יניר (נובמבר), ניקוי מסנני עמודות מים כל 12 חודשים ע״י טרייטל, בדיקת בטיחות ע״י בודק מוסמך כל 14 חודשים.',
      },
    ],
  },
  {
    id: 'miele-washers',
    order: 2,
    name: 'מכונות שטיפה MIELE',
    domain: 'עיקור ושטיפה',
    searchKeyword: 'Miele',
    duties: [
      {
        frequency: 'quarterly',
        text: 'החלפת מסנן מים, בדיקה כללית (נזילות / רעשים / מכלי ביניים).',
      },
      {
        frequency: 'external',
        text: 'טיפול מונע שנתי ע״י חברת יגב כל 12 חודשים (ספטמבר).',
      },
    ],
  },
  {
    id: 'ultrasonic',
    order: 3,
    name: 'אמבטיות אולטרסוניק',
    domain: 'עיקור ושטיפה',
    searchKeyword: 'אולטרסוניק',
    duties: [
      {
        frequency: 'quarterly',
        text: 'תקינות כללית ושלמות המכשיר, מכסה/צירים/בוכנות גז, אטם מכסה, מפסק בטיחות, תא שטיפה ומסנן ניקוז, סל כלים וצינוריות שטיפה, בדיקת נזילות מים ודטרגנט.',
      },
    ],
  },
  {
    id: 'drying-cabinets',
    order: 4,
    name: 'ארונות ייבוש (Steelco)',
    domain: 'עיקור ושטיפה',
    searchKeyword: 'ייבוש',
    duties: [
      {
        frequency: 'annual',
        text: 'החלפת פילטר אוויר (יוני שבוע 4); החלפת פילטר HEPA כל 5 שנים.',
      },
    ],
  },
  {
    id: 'bedpan-washers',
    order: 5,
    name: 'שוטפי סירים',
    domain: 'ציוד במחלקות',
    searchKeyword: 'שוטפי סירים',
    duties: [
      {
        frequency: 'quarterly',
        text: 'הפעלה ובדיקת תקינות, חיזוק חיבורים בצנרת מים למניעת נזילות, בדיקת נזילות סבון ותקינות משאבת סבון.',
      },
    ],
  },
  {
    id: 'hot-water-pumps',
    order: 6,
    name: 'משאבות מים חמים',
    domain: 'אוויר טכני ומים',
    searchKeyword: 'משאב',
    duties: [
      {
        frequency: 'monthly',
        text: 'בדיקת נזילות מים מהמשאבה, שמן סיכה על הברזים, סגירה/פתיחה של ברזים לפני ואחרי המשאבה, בדיקת תקינות מנומטר וניקוי סנן בקו מים (אם קיים).',
      },
    ],
  },
  {
    id: 'air-compressors',
    order: 7,
    name: 'מדחסי אוויר טכני',
    domain: 'אוויר טכני ומים',
    searchKeyword: 'מדחס',
    duties: [
      {
        frequency: 'monthly',
        text: 'בדיקת חיבורי צנרת והידוק למניעת דליפות, ניקוי צלעות מעבה ומסנן אוויר (אם קיים), בדיקת כניסה לעבודה/עצירה, ניקוז מים וברזים, רישום שעות עבודה/דחיסה.',
      },
      {
        frequency: 'external',
        text: 'טיפול כל 4000/8000 שעות עבודה ע״י אוטומציה ירוחם; בדיקת בטיחות ע״י בודק מוסמך כל 26 חודשים.',
      },
    ],
  },
  {
    id: 'food-terminals',
    order: 8,
    name: 'טרמינלים לחימום אוכל',
    domain: 'ציוד במחלקות',
    searchKeyword: 'טרמינל',
    duties: [
      {
        frequency: 'quarterly',
        text: 'בדיקת תקינות חימום/קירור, בדיקת התאמת תוכניות עבודה לפי שעות בפועל (בוקר/צהריים/ערב), הכנסת/הוצאת עגלות ובדיקת אטמים.',
      },
    ],
  },
  {
    id: 'heating-carts',
    order: 9,
    name: 'עגלות חימום',
    domain: 'ציוד במחלקות',
    searchKeyword: 'עגלות',
    duties: [
      {
        frequency: 'quarterly',
        text: 'שימון צירים וגלגלים, חיזוק ברגים, בדיקת תקינות ידיות אחיזה, מנעולים ואטמים בעגלות ובטרמינלים.',
      },
    ],
  },
  {
    id: 'electric-beds',
    order: 10,
    name: 'מיטות חשמליות ולולים',
    domain: 'מיטות ומנופים',
    searchKeyword: 'מיטות',
    duties: [
      {
        frequency: 'quarterly',
        text: 'בדיקת תקינות דפנות המיטה, בדיקת תקינות גלגלים + מעצור, הפעלה ובדיקת תקינות כללית (ב־24 מחלקות).',
      },
    ],
  },
  {
    id: 'patient-hoists',
    order: 11,
    name: 'מנופי הרמת אדם',
    domain: 'מיטות ומנופים',
    searchKeyword: 'מנופ',
    duties: [
      {
        frequency: 'monthly',
        text: 'בדיקת תקינות המנוף למעלה/למטה ולצדדים, בדיקת תקינות המטען, בדיקת תקינות מפסק חירום.',
      },
      {
        frequency: 'external',
        text: 'בדיקת בטיחות ע״י בודק מוסמך כל 12 חודשים (יוני).',
      },
    ],
  },
  {
    id: 'central-kitchen',
    order: 12,
    name: 'ציוד מטבח מרכזי',
    domain: 'מטבח ומעלונים',
    searchKeyword: 'מטבח',
    duties: [
      {
        frequency: 'quarterly',
        text: 'בדיקת תקינות למיקסרים, תנורים, מדיח כלים/תבניות חלבי ובשרי, מסוע חלבי, מסוע פס חלוקה, מכונות קיצוץ/קילוף ושטיפת ירקות וסירי קיטור.',
      },
      {
        frequency: 'external',
        text: 'בדיקת בטיחות ע״י בודק מוסמך כל 12 חודשים.',
      },
    ],
  },
  {
    id: 'elevators',
    order: 13,
    name: 'מעליות',
    domain: 'מעליות ומעלונים',
    searchKeyword: 'מעלית',
    duties: [
      {
        frequency: 'external',
        text: 'בדיקת תקינות ע״י טכנאי מוסמך כל חודש; בדיקת בטיחות חצי־שנתית ע״י בודק מוסמך (פברואר ואוגוסט).',
      },
    ],
  },
];
