// טסט שמירה על שכבת הבסיס הקנונית (shared/truth/mechanixTruthData.ts).
// המספרים כאן מקובעים בכוונה: כל שינוי בנתוני הבסיס — הוספה, מחיקה או עריכה
// שמשנה כמויות — שובר את הטסט הזה ואת ה־CI. זה מנגנון ההגנה על מקור האמת:
// שינוי נתוני בסיס חייב לעבור כשינוי מודע שמעדכן גם את הטסט הזה, באישור מפורש.
import {describe, expect, it} from 'vitest';
import {
  EXTERNAL_VENDORS,
  INSPECTION_FORMS,
  INVENTORY_ASSETS,
  MAINTENANCE_SPECS,
  SCHEDULE_RULES,
  getInventorySummary,
} from '@shared/truth/mechanixTruthData';

describe('truth data guard — canonical base layer', () => {
  it('keeps the inventory summary counts fixed', () => {
    const summary = getInventorySummary();
    expect(summary.equipmentRecords).toBe(129);
    expect(summary.equipmentUnits).toBe(193);
    expect(summary.warmingCartsUnits).toBe(21);
    expect(summary.totalBedsAndCribs).toBe(518);
    expect(summary.bedsDepartments).toBe(24);
    expect(summary.grandTotalUnits).toBe(711);
    expect(summary.totalForms).toBe(14);
    expect(summary.totalSpecs).toBe(12);
    expect(summary.totalVendors).toBe(22);
  });

  it('keeps the base data array lengths fixed', () => {
    expect(INVENTORY_ASSETS).toHaveLength(129);
    expect(INSPECTION_FORMS).toHaveLength(14);
    expect(MAINTENANCE_SPECS).toHaveLength(12);
    expect(SCHEDULE_RULES).toHaveLength(22);
    expect(EXTERNAL_VENDORS).toHaveLength(22);
  });
});
