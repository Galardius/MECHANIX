import {describe, expect, it} from 'vitest';
import {validateEquipmentBatch} from '../../server/services/equipmentImport';

const row = {
  eqId: 'TEST-01', name: 'ציוד בדיקה', category: 'בדיקה', family: 'בדיקה',
  building: 'מבנה בדיקה', department: 'מחלקת בדיקה', isUnscheduled: true,
  status: 'active', recordKind: 'individual', quantity: 1,
};

describe('pilot CSV import', () => {
  it('accepts distinct rows without optional identifiers and strips supplied unit IDs', () => {
    const parsed = validateEquipmentBatch([{...row, unitId: 'ignored'}, {...row, eqId: 'TEST-02'}], []);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).not.toHaveProperty('unitId');
  });

  it.each(['eqId', 'serialNumber', 'assetNumber', 'qrCode'])('blocks duplicate %s', (key) => {
    const first = {...row, [key]: 'ABC'};
    const second = {...row, eqId: 'TEST-02', [key]: ' abc '};
    expect(() => validateEquipmentBatch([first, second], [])).toThrow();
    expect(() => validateEquipmentBatch([second], [
      {serialNumber: null, assetNumber: null, qrCode: null, ...first},
    ])).toThrow();
  });

  it('blocks invalid or oversized batches', () => {
    expect(() => validateEquipmentBatch([], [])).toThrow();
    expect(() => validateEquipmentBatch([{...row, isUnscheduled: false}], [])).toThrow();
    expect(() => validateEquipmentBatch([{...row, status: 'archived'}], [])).toThrow();
    expect(() => validateEquipmentBatch([{...row, quantity: 2}], [])).toThrow();
    const rows = Array.from({length: 51}, (_, i) => ({...row, eqId: 'TEST-' + i}));
    expect(() => validateEquipmentBatch(rows, [])).toThrow();
    expect(validateEquipmentBatch(rows.slice(1), [])).toHaveLength(50);
  });
});
