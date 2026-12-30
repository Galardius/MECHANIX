export interface EquipmentMappingRecord {
  readonly num: number;
  readonly domain: string;
  readonly group: string;
  readonly location: string;
  readonly desc: string;
  readonly qty: number;
  readonly vendor: string;
  readonly notes: string;
}

export interface EquipmentSerialRecord {
  readonly num: number;
  readonly type: string;
  readonly name: string;
  readonly location: string;
  readonly volume: string;
  readonly serial: string;
  readonly vendor: string;
}

export interface DepartmentBedsRecord {
  readonly num: number;
  readonly dept: string;
  readonly electric: number;
  readonly exam: number;
  readonly cribs: number;
  readonly total: number;
  readonly notes: string;
}

export const EQUIPMENT_MAPPING_RECORDS: readonly EquipmentMappingRecord[] = [
  {num: 1, domain: 'עיקור ושטיפה', group: 'אוטוקלבים', location: 'אספקה סטרילית', desc: 'אוטוקלבים מס׳ 11, 12 ו־13 (1,000 ליטר כ״א)', qty: 3, vendor: 'Tuttnauer', notes: 'סידוריים: 17120550, 14050502, 14050500; ולידציה 12 חודשים, טרייטל 12 חודשים'},
  {num: 2, domain: 'עיקור ושטיפה', group: 'אוטוקלבים', location: 'חדר ניתוח', desc: 'אוטוקלב חדר ניתוח (85 ליטר)', qty: 1, vendor: 'Tuttnauer', notes: 'סידורי: 18030131'},
  {num: 3, domain: 'עיקור ושטיפה', group: 'אוטוקלבים', location: 'מרפאת שיניים בסיכון', desc: 'אוטוקלבים מס׳ 1 ו־2 (ילדים + מבוגרים, 23 ליטר כ״א)', qty: 2, vendor: 'Tuttnauer', notes: 'סידוריים: FD27B2511191 (ילדים), 23091223 (מבוגרים)'},
  {num: 4, domain: 'עיקור ושטיפה', group: 'מכונות שטיפה', location: 'אספקה סטרילית', desc: 'מכונות שטיפה Miele מס׳ 1 עד 3', qty: 3, vendor: 'Miele / יגב', notes: 'סידוריים: 74404730, 74378363, 74378579; טיפול שנתי ע״י יגב'},
  {num: 5, domain: 'עיקור ושטיפה', group: 'מכונות שטיפה', location: 'חדר ניתוח', desc: 'מכונת שטיפה Steelco', qty: 1, vendor: 'Steelco', notes: ''},
  {num: 6, domain: 'עיקור ושטיפה', group: 'מכונות שטיפה', location: 'בית מרקחת', desc: 'מכונת שטיפה', qty: 1, vendor: '', notes: ''},
  {num: 7, domain: 'עיקור ושטיפה', group: 'מכונות שטיפה', location: 'מטבח חלב', desc: 'מכונות שטיפה לבקבוקים (Miele ו־Tuttnauer)', qty: 2, vendor: 'Miele (יגב) / Tuttnauer', notes: ''},
  {num: 8, domain: 'עיקור ושטיפה', group: 'ארונות ייבוש', location: 'אספקה סטרילית', desc: 'ארונות ייבוש Steelco', qty: 2, vendor: 'Steelco', notes: 'החלפת פילטר אוויר שנתי, HEPA כל 5 שנים'},
  {num: 9, domain: 'עיקור ושטיפה', group: 'אוטמי שקיות', location: 'אספקה סטרילית', desc: 'אוטמי שקיות HAWO', qty: 3, vendor: 'HAWO', notes: ''},
  {num: 10, domain: 'עיקור ושטיפה', group: 'אמבטיות אולטרסוניק', location: 'אספקה סטרילית', desc: 'אמבטיות אולטרסוניק (×3)', qty: 3, vendor: 'Tuttnauer / Steelco', notes: 'סידוריים Tuttnauer: 1809210KJ034, 1809210EY023'},
  {num: 11, domain: 'עיקור ושטיפה', group: 'שוטף עגלות', location: 'אספקה סטרילית', desc: 'שוטף עגלות מעבר', qty: 1, vendor: '', notes: 'נוסף לפי המיפוי המאוחד 06.12.2026'},
  {num: 12, domain: 'אוויר טכני ומים', group: 'מדחסי אוויר', location: 'מאגר 300/600', desc: 'מדחס אוויר', qty: 2, vendor: 'אוטומציה ירוחם', notes: 'טיפול 4000/8000 שעות; בודק בטיחות כל 26 חודשים'},
  {num: 13, domain: 'אוויר טכני ומים', group: 'מדחסי אוויר', location: 'טקסטיל', desc: 'מדחס אוויר', qty: 1, vendor: 'אוטומציה ירוחם', notes: ''},
  {num: 14, domain: 'אוויר טכני ומים', group: 'מדחסי אוויר', location: 'תחבורה', desc: 'מדחס אוויר', qty: 1, vendor: 'אוטומציה ירוחם', notes: ''},
  {num: 15, domain: 'אוויר טכני ומים', group: 'מדחסי אוויר', location: 'מרפאת שיניים בסיכון', desc: 'מדחס אוויר', qty: 2, vendor: 'אוטומציה ירוחם', notes: ''},
  {num: 16, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'נשים', desc: 'מעלית טיסנקרופ', qty: 1, vendor: 'טיסנקרופ', notes: 'חודשי + חצי־שנתי בודק מוסמך'},
  {num: 17, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מרכז שיקום', desc: 'מעליות לדיקו', qty: 3, vendor: 'לדיקו', notes: 'חודשי + חצי־שנתי בודק מוסמך'},
  {num: 18, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מרפאות חוץ', desc: 'מעליות KONE', qty: 3, vendor: 'KONE', notes: 'חודשי + חצי־שנתי בודק מוסמך'},
  {num: 19, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'פגייה', desc: 'מעליות שינדלר', qty: 3, vendor: 'שינדלר', notes: 'חודשי + חצי־שנתי בודק מוסמך'},
  {num: 20, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'בניין אשפוז', desc: 'מעליות כפיר', qty: 2, vendor: 'כפיר', notes: 'חודשי + חצי־שנתי בודק מוסמך'},
  {num: 21, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מבנה כירורגי, כניסה למתחם אתנחתא', desc: 'מעליות אלקטרה, מס׳ 21, 22, 23', qty: 3, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 22, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מבנה כירורגי, כניסה לחדר ניתוח', desc: 'מעליות אלקטרה, מס׳ 26, 27, 28', qty: 3, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 23, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'בניין אשפוז, ליד שילב', desc: 'מעליות אלקטרה, מס׳ 11, 12, 13', qty: 3, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 24, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מבנה כירורגי, ליד ילדים וט״נ ילדים', desc: 'מעליות אלקטרה, מס׳ 37, 38', qty: 2, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 25, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מבנה כירורגי, בתוך ילדים וט״נ ילדים', desc: 'מעליות אלקטרה, מס׳ 35, 36', qty: 2, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 26, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'מבנה 400, ליד נוירולוגיה', desc: 'מעלית אלקטרה, מס׳ 5', qty: 1, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 27, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'בניין אשפוז, בתוך שיקום לב', desc: 'מעלית אלקטרה, מס׳ 1', qty: 1, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 28, domain: 'מעליות ומעלונים', group: 'מעליות', location: 'אספקה סטרילית', desc: 'מעליות אלקטרה, מס׳ 32, 33, 34', qty: 3, vendor: 'אלקטרה מעליות', notes: ''},
  {num: 29, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'פסיכיאטריה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000016009'},
  {num: 30, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'גריאטריה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: ''},
  {num: 31, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'פנימית ד׳', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000044455'},
  {num: 32, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'נשים', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 0000044460'},
  {num: 33, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'יולדות', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | אין ברקוד'},
  {num: 34, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'חדר לידה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000044459'},
  {num: 35, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'פנימית א׳', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000016020'},
  {num: 36, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'פנימית ב׳', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 2000102'},
  {num: 37, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'פנימית ג׳', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000016017'},
  {num: 38, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'אורולוגיה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000044458'},
  {num: 39, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'ילדים', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 0000016015'},
  {num: 40, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'טיפול נמרץ לב', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000016018'},
  {num: 41, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'טיפול נמרץ ילדים', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000021733'},
  {num: 42, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'טיפול נמרץ נשימתי', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000016016'},
  {num: 43, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'נוירולוגיה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 2000034'},
  {num: 44, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'התאוששות (חדר ניתוח)', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 0000021754'},
  {num: 45, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'כירורגיה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 2000103'},
  {num: 46, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'אורתופדיה', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA JT-50 | ברקוד: 0000042110'},
  {num: 47, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'מיון שוכבים', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 0000044489'},
  {num: 48, domain: 'ציוד במחלקות', group: 'שוטפי סירים', location: 'מרכז שיקום (קומה 1)', desc: 'שוטף סירים', qty: 1, vendor: 'זוהר דליה (LAMBER)', notes: 'דגם SABRA LY-50 | ברקוד: 0000021796'},
  {num: 49, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'פנימית ד׳', desc: '2 טרמינלים לחימום אוכל + 2 עגלות', qty: 2, vendor: 'יואל', notes: 'טיפול תלת־חודשי'},
  {num: 50, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'פנימית ה׳', desc: 'טרמינל לחימום אוכל + 2 עגלות', qty: 1, vendor: 'יואל', notes: ''},
  {num: 51, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'נוירולוגיה', desc: 'טרמינל לחימום אוכל + עגלה אחת', qty: 1, vendor: 'יואל', notes: ''},
  {num: 52, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'פנימית א׳', desc: 'טרמינל לחימום אוכל + 2 עגלות', qty: 1, vendor: 'יואל', notes: ''},
  {num: 53, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'פנימית ב׳', desc: 'טרמינל לחימום אוכל + 2 עגלות', qty: 1, vendor: 'יואל', notes: ''},
  {num: 54, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'פנימית ג׳', desc: 'טרמינל לחימום אוכל + 2 עגלות', qty: 1, vendor: 'יואל', notes: ''},
  {num: 55, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'גריאטריה', desc: 'טרמינל לחימום אוכל + עגלה אחת', qty: 1, vendor: 'יואל', notes: ''},
  {num: 56, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'קרדיולוגיה', desc: 'טרמינל לחימום אוכל + עגלה אחת', qty: 1, vendor: 'יואל', notes: ''},
  {num: 57, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'עיניים', desc: 'טרמינל לחימום אוכל + עגלה אחת', qty: 1, vendor: 'יואל', notes: ''},
  {num: 58, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'אורתופדיה', desc: 'טרמינל לחימום אוכל + עגלה אחת', qty: 1, vendor: 'יואל', notes: ''},
  {num: 59, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'כירורגיה', desc: '2 טרמינלים לחימום אוכל + עגלה אחת', qty: 2, vendor: 'יואל', notes: ''},
  {num: 60, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'ילדים', desc: 'טרמינל לחימום אוכל + עגלה אחת', qty: 1, vendor: 'יואל', notes: ''},
  {num: 61, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'שיקום', desc: 'טרמינל לחימום אוכל + 2 עגלות', qty: 1, vendor: 'יואל', notes: ''},
  {num: 62, domain: 'ציוד במחלקות', group: 'טרמינלים לחימום אוכל', location: 'אורולוגיה', desc: '2 טרמינלים לחימום אוכל + 2 עגלות', qty: 2, vendor: 'יואל', notes: ''},
  {num: 63, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'פנימית ד׳', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: 'ביקורת חודשית + בודק מוסמך שנתי'},
  {num: 64, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'פנימית ה׳', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 65, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'נוירולוגיה', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 66, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'פנימית א׳', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 67, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'פנימית ב׳', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 68, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'פנימית ג׳', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 69, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'גריאטריה', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 70, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'קרדיולוגיה', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 71, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'עיניים', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 72, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'אורתופדיה', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 73, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'כירורגיה', desc: 'מנוף רצפתי', qty: 1, vendor: '', notes: ''},
  {num: 74, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'כירורגיה', desc: 'מנופים תקרתיים', qty: 4, vendor: '', notes: ''},
  {num: 75, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'ילדים', desc: 'מנוף הרמת אדם', qty: 1, vendor: '', notes: ''},
  {num: 76, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'שיקום', desc: 'מנופים ניידים', qty: 4, vendor: '', notes: ''},
  {num: 77, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'שיקום', desc: 'מנופים תקרתיים', qty: 2, vendor: '', notes: ''},
  {num: 78, domain: 'מיטות ומנופים', group: 'מנופי הרמת אדם', location: 'בריכת השיקום', desc: 'מנוף בריכה הידראולי', qty: 1, vendor: '', notes: ''},
  {num: 79, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'פסיכיאטריה', desc: 'משאבת סחרור', qty: 1, vendor: 'SAER', notes: '1 HP | 2900 RPM'},
  {num: 80, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'גריאטריה (ישנה)', desc: 'משאבת לחץ', qty: 1, vendor: 'Wilo', notes: '1.1 kW | 8 m³/h'},
  {num: 81, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'פנימית ד׳', desc: 'משאבת לחץ', qty: 1, vendor: 'Wilo', notes: '0.55 kW | 5 m³/h'},
  {num: 82, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'פנימית ד׳', desc: 'משאבת סחרור', qty: 1, vendor: 'EBARA', notes: '0.5 HP | 2850 RPM'},
  {num: 83, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'פנימית ה׳', desc: 'משאבת לחץ', qty: 1, vendor: 'SIEMENS', notes: '250 W | 2875 RPM'},
  {num: 84, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'נוירולוגיה', desc: 'משאבת סחרור', qty: 1, vendor: 'Wilo', notes: '550 W'},
  {num: 85, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'חדר ניתוח אשפוז יום', desc: 'משאבת סחרור', qty: 1, vendor: 'LEROY SOMER', notes: '0.55 kW | 1430 RPM'},
  {num: 86, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'חדר ניתוח אשפוז יום', desc: 'משאבת לחץ', qty: 1, vendor: '', notes: ''},
  {num: 87, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'נשים', desc: 'משאבת לחץ', qty: 1, vendor: 'Pedrollo', notes: '0.5 HP | 10 m³/h'},
  {num: 88, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'יולדות', desc: 'משאבת לחץ', qty: 1, vendor: 'Wilo', notes: '0.55 kW'},
  {num: 89, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'יולדות', desc: 'משאבות סחרור', qty: 2, vendor: 'Calpeda / DAB', notes: 'Calpeda 1 HP (2900) + DAB 0.75 HP (2890)'},
  {num: 90, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'חדר לידה', desc: 'משאבות סחרור', qty: 2, vendor: 'DAB / GRUNDFOS', notes: 'DAB 510 W + GRUNDFOS'},
  {num: 91, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'חדר לידה', desc: 'משאבת לחץ', qty: 1, vendor: 'Pedrollo', notes: '1 HP | 2900 RPM'},
  {num: 92, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'פגייה (ישנה)', desc: 'משאבת סחרור', qty: 1, vendor: 'SAER', notes: '0.5 HP | 2900 RPM'},
  {num: 93, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'פגייה (חדשה)', desc: 'משאבת סחרור', qty: 1, vendor: '', notes: ''},
  {num: 94, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'ביה״ס לאחיות', desc: 'משאבות סחרור', qty: 2, vendor: 'Wilo', notes: 'Wilo 0.75 kW (2750) + משאבת סחרור נוספת'},
  {num: 95, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'מרפאות חוץ', desc: 'משאבת לחץ', qty: 1, vendor: 'EBARA', notes: '1.8 HP | 2875 RPM'},
  {num: 96, domain: 'אוויר טכני ומים', group: 'משאבות מים חמים', location: 'מרפאות חוץ', desc: 'משאבת סחרור', qty: 1, vendor: 'GRUNDFOS', notes: '2865 RPM'},
  {num: 97, domain: 'מטבח ומעלונים', group: 'סירי קיטור', location: 'מטבח', desc: 'סירי קיטור רגילים', qty: 5, vendor: '', notes: 'טיפול תלת־חודשי + בודק בטיחות שנתי'},
  {num: 98, domain: 'מטבח ומעלונים', group: 'סירי קיטור', location: 'מטבח', desc: 'סירי קיטור חשמליים', qty: 2, vendor: '', notes: 'עם מחולל קיטור עצמאי'},
  {num: 99, domain: 'מטבח ומעלונים', group: 'תנורים', location: 'מטבח · בשרי', desc: 'תנורים (RATIONAL)', qty: 3, vendor: 'ניגא שף', notes: 'SCC-WE202 / CMP61'},
  {num: 100, domain: 'מטבח ומעלונים', group: 'תנורים', location: 'מטבח · חלבי', desc: 'תנורים', qty: 2, vendor: 'ניגא שף / קירוסקאי-פלבם', notes: 'RATIONAL CMP202 + תנור חלבי'},
  {num: 101, domain: 'מטבח ומעלונים', group: 'תנורים', location: 'מטבח · קונדיטוריה', desc: 'תנורים', qty: 2, vendor: 'קירוסקאי-פלבם', notes: 'כולל BISTROT 1064'},
  {num: 102, domain: 'מטבח ומעלונים', group: 'מדיחי תבניות', location: 'מטבח · חלבי', desc: 'מדיח תבניות', qty: 1, vendor: 'שירותי גולן', notes: ''},
  {num: 103, domain: 'מטבח ומעלונים', group: 'מדיחי תבניות', location: 'מטבח · בשרי', desc: 'מדיח תבניות', qty: 1, vendor: 'שירותי גולן', notes: ''},
  {num: 104, domain: 'מטבח ומעלונים', group: 'מיקסרים', location: 'מטבח · קונדיטוריה', desc: 'מיקסר', qty: 1, vendor: 'א-מצגר (HOBART)', notes: ''},
  {num: 105, domain: 'מטבח ומעלונים', group: 'מיקסרים', location: 'מטבח · בשרי', desc: 'מיקסר', qty: 1, vendor: 'א-מצגר (HOBART)', notes: 'HOBART H-600T'},
  {num: 106, domain: 'מטבח ומעלונים', group: 'מיקסרים', location: 'מטבח · חלבי', desc: 'מיקסר', qty: 1, vendor: 'א-מצגר (HOBART)', notes: 'HOBART HR800'},
  {num: 107, domain: 'מטבח ומעלונים', group: 'מכונות לקילוף ירקות', location: 'מטבח · קומה תחתונה', desc: 'מכונות לקילוף ירקות', qty: 2, vendor: 'נירומטל', notes: ''},
  {num: 108, domain: 'מטבח ומעלונים', group: 'שטיפת ירקות', location: 'מטבח', desc: 'ג׳קוזי לשטיפת ירקות', qty: 1, vendor: '', notes: ''},
  {num: 109, domain: 'מטבח ומעלונים', group: 'מכונות לקיצוץ ירקות', location: 'מטבח', desc: 'מכונות לקיצוץ ירקות', qty: 6, vendor: 'שאלת (גדולה)', notes: ''},
  {num: 110, domain: 'מעליות ומעלונים', group: 'מעלונים', location: 'רמפה · קומה -2', desc: 'מעלון, תעמל מזרע', qty: 1, vendor: 'אלקטרה – תעמל מזרע', notes: 'במת הרמה / מעלון'},
  {num: 111, domain: 'מעליות ומעלונים', group: 'מעלונים', location: 'טקסטיל', desc: 'מעלון, תעמל מזרע', qty: 1, vendor: 'אלקטרה – תעמל מזרע', notes: ''},
  {num: 112, domain: 'מעליות ומעלונים', group: 'מעלונים', location: 'מטבח', desc: 'מעלון, תעמל מזרע', qty: 1, vendor: 'אלקטרה – תעמל מזרע', notes: ''},
  {num: 113, domain: 'מטבח ומעלונים', group: 'מסועים', location: 'מטבח', desc: 'מסוע פס חלוקת אוכל', qty: 1, vendor: 'ניגא שף / פלמב (BLANCO)', notes: ''},
  {num: 114, domain: 'מטבח ומעלונים', group: 'מסועים', location: 'מטבח', desc: 'מסוע כלים דו־כיווני משותף לבשרי ולחלבי', qty: 1, vendor: 'ניגא שף / פלמב (BLANCO)', notes: ''},
];

export const EQUIPMENT_SERIAL_RECORDS: readonly EquipmentSerialRecord[] = [
  {num: 1, type: 'אוטוקלב', name: 'אוטוקלב Tuttnauer מס׳ 11', location: 'אספקה סטרילית', volume: '1,000 ליטר', serial: '17120550', vendor: 'Tuttnauer'},
  {num: 2, type: 'אוטוקלב', name: 'אוטוקלב Tuttnauer מס׳ 12', location: 'אספקה סטרילית', volume: '1,000 ליטר', serial: '14050502', vendor: 'Tuttnauer'},
  {num: 3, type: 'אוטוקלב', name: 'אוטוקלב Tuttnauer מס׳ 13', location: 'אספקה סטרילית', volume: '1,000 ליטר', serial: '14050500', vendor: 'Tuttnauer'},
  {num: 4, type: 'אוטוקלב', name: 'אוטוקלב חדר ניתוח', location: 'אספקה סטרילית / חדר ניתוח', volume: '85 ליטר', serial: '18030131', vendor: 'Tuttnauer'},
  {num: 5, type: 'אוטוקלב', name: 'אוטוקלב מרפאת שיניים – ילדים', location: 'מרפאת שיניים בסיכון', volume: '23 ליטר', serial: 'FD27B2511191', vendor: 'Tuttnauer'},
  {num: 6, type: 'אוטוקלב', name: 'אוטוקלב מרפאת שיניים – מבוגרים', location: 'מרפאת שיניים בסיכון', volume: '23 ליטר', serial: '23091223', vendor: 'Tuttnauer'},
  {num: 7, type: 'מחולל קיטור', name: 'מחולל קיטור Tuttnauer מס׳ 11', location: 'אספקה סטרילית', volume: '', serial: '14081246', vendor: 'Tuttnauer'},
  {num: 8, type: 'מחולל קיטור', name: 'מחולל קיטור Tuttnauer מס׳ 12', location: 'אספקה סטרילית', volume: '', serial: '17071717', vendor: 'Tuttnauer'},
  {num: 9, type: 'מחולל קיטור', name: 'מחולל קיטור Tuttnauer מס׳ 13', location: 'אספקה סטרילית', volume: '', serial: '1303713', vendor: 'Tuttnauer'},
  {num: 10, type: 'אולטרה־סוניק', name: 'אולטרה־סוניק Tuttnauer מס׳ 1', location: 'אספקה סטרילית', volume: '', serial: '1809210KJ034', vendor: 'Tuttnauer'},
  {num: 11, type: 'אולטרה־סוניק', name: 'אולטרה־סוניק Tuttnauer מס׳ 2', location: 'אספקה סטרילית', volume: '', serial: '1809210EY023', vendor: 'Tuttnauer'},
  {num: 12, type: 'מכונת שטיפה', name: 'מכונת שטיפה Miele מס׳ 1', location: 'אספקה סטרילית', volume: '', serial: '74404730', vendor: 'Miele / יגב'},
  {num: 13, type: 'מכונת שטיפה', name: 'מכונת שטיפה Miele מס׳ 2', location: 'אספקה סטרילית', volume: '', serial: '74378363', vendor: 'Miele / יגב'},
  {num: 14, type: 'מכונת שטיפה', name: 'מכונת שטיפה Miele מס׳ 3', location: 'אספקה סטרילית', volume: '', serial: '74378579', vendor: 'Miele / יגב'},
];

export const DEPARTMENT_BEDS_RECORDS: readonly DepartmentBedsRecord[] = [
  {num: 1, dept: 'מערך קרדיולוגי', electric: 1, exam: 4, cribs: 0, total: 5, notes: ''},
  {num: 2, dept: 'לב ביניים', electric: 13, exam: 0, cribs: 0, total: 13, notes: ''},
  {num: 3, dept: 'כלי דם / דופלקס', electric: 0, exam: 3, cribs: 0, total: 3, notes: ''},
  {num: 4, dept: 'גריאטריה', electric: 24, exam: 0, cribs: 0, total: 24, notes: ''},
  {num: 5, dept: 'פנימית א׳', electric: 24, exam: 0, cribs: 0, total: 24, notes: ''},
  {num: 6, dept: 'פנימית ב׳', electric: 32, exam: 0, cribs: 0, total: 32, notes: ''},
  {num: 7, dept: 'פנימית ג׳', electric: 41, exam: 0, cribs: 0, total: 41, notes: ''},
  {num: 8, dept: 'פנימית ד׳', electric: 17, exam: 0, cribs: 0, total: 17, notes: ''},
  {num: 9, dept: 'פנימית ה׳', electric: 33, exam: 0, cribs: 0, total: 33, notes: ''},
  {num: 10, dept: 'נוירולוגיה', electric: 16, exam: 0, cribs: 0, total: 16, notes: ''},
  {num: 11, dept: 'אורתופדיה', electric: 36, exam: 0, cribs: 0, total: 36, notes: ''},
  {num: 12, dept: 'מרכז שיקום', electric: 35, exam: 11, cribs: 0, total: 46, notes: ''},
  {num: 13, dept: 'כירורגיה', electric: 36, exam: 0, cribs: 0, total: 36, notes: ''},
  {num: 14, dept: 'אורולוגיה', electric: 23, exam: 0, cribs: 0, total: 23, notes: ''},
  {num: 15, dept: 'נפרולוגיה חדשה', electric: 16, exam: 0, cribs: 0, total: 16, notes: ''},
  {num: 16, dept: 'דיאליזה', electric: 3, exam: 0, cribs: 0, total: 3, notes: ''},
  {num: 17, dept: 'עיניים', electric: 19, exam: 1, cribs: 0, total: 20, notes: ''},
  {num: 18, dept: 'יולדות', electric: 53, exam: 0, cribs: 0, total: 53, notes: '42 + 11 במחלקת הצנתורים הישנה'},
  {num: 19, dept: 'נשים', electric: 17, exam: 0, cribs: 0, total: 17, notes: ''},
  {num: 20, dept: 'היריון בסיכון', electric: 13, exam: 0, cribs: 0, total: 13, notes: ''},
  {num: 21, dept: 'ילדים', electric: 17, exam: 0, cribs: 21, total: 38, notes: 'הלולים חשמליים'},
  {num: 22, dept: 'אשפוז יום ילדים', electric: 1, exam: 0, cribs: 2, total: 3, notes: 'הלולים חשמליים'},
  {num: 23, dept: 'טיפול נמרץ ילדים', electric: 2, exam: 0, cribs: 3, total: 5, notes: 'הלולים חשמליים'},
  {num: 24, dept: 'כללי', electric: 1, exam: 0, cribs: 0, total: 1, notes: 'מיטה לכבדי משקל, ללא שיוך למחלקה'},
];

export const EQUIPMENT_MAPPING_DOMAINS: readonly string[] = Array.from(
  new Set(EQUIPMENT_MAPPING_RECORDS.map((row) => row.domain)),
);
