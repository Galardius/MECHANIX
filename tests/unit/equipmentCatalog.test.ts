import {describe, expect, it} from 'vitest';
import {catalogSummary, familyKey, locationKey, lookupCode, matchesEquipment} from '@shared/domain/equipmentCatalog';
import {auditSource} from '@shared/domain/sourceAudit';
import {equipmentCatalogSchema, equipmentSearch} from '@shared/schemas/equipment';
import {buildDemoEquipment} from '@/services/demoFixtures';
import {DemoMechanixService} from '@/services/demoRepository';

const rows = buildDemoEquipment();
const first = rows[0];

describe('equipment catalog', () => {
  it('validates copies and rejects duplicate IDs, invalid counts and contradictory plans', () => {
    expect(equipmentCatalogSchema.parse(rows)).toEqual(rows);
    for (const bad of [
      [first, {...first, eqId: first.eqId.toLowerCase()}],
      [{...first, recordKind: 'individual', quantity: 2}], [{...first, recordKind: 'group', quantity: 0}],
      [{...first, isUnscheduled: true}], [{...first, eqId: ' '}],
    ]) expect(equipmentCatalogSchema.safeParse(bad).success).toBe(false);
  });
  it('keeps records, physical units, floors and categories distinct', () => {
    const other = {...first, category: 'B', location: {...first.location, floor: '2'}};
    expect(locationKey(first)).not.toBe(locationKey(other));
    expect(familyKey(first)).not.toBe(familyKey(other));
    const summary = catalogSummary(rows);
    expect(summary.units).toBe(690);
    expect(summary.departments.reduce((sum, d) => sum + d.totalUnits, 0)).toBe(690);
    expect(summary.families.reduce((sum, f) => sum + f.equipmentCount, 0)).toBe(138);
  });
  it('matches global and list search across technical fields', async () => {
    const service = new DemoMechanixService();
    for (const q of ['MECH:BZ-EQ-002', '18030131', '0000016009', 'חדר ניתוח BZ-EQ-002']) {
      const found = (await service.searchGlobal(q)).equipment;
      expect(found).toHaveLength(1);
      expect(found).toEqual(rows.filter(e => matchesEquipment(e, q)));
    }
    expect(matchesEquipment({...first, assetNumber: 'T-0001'}, 't-0001')).toBe(true);
  });
  it('preserves exact ties and never guesses a QR match', () => {
    expect(lookupCode(rows, 'BZ-EQ-01')).toHaveLength(10);
    expect(lookupCode(rows, 'UNKNOWN-999')).toHaveLength(0);
    const similar = {...first, eqId: first.eqId + '-2', qrCode: undefined};
    expect(lookupCode([similar, first], first.eqId)).toEqual([first]);
    expect(lookupCode([{...similar, serialNumber: first.eqId}, first], first.eqId)).toHaveLength(2);
  });
  it('handles numeric searches and malformed URL filters', () => {
    expect(equipmentSearch.parse({q: 123, status: {}, location: []})).toMatchObject({q: '123', status: undefined, location: undefined});
  });
});

describe('read-only source reconciliation', () => {
  const source = {
    equipment: [{eq_id: 'A', dept_id: 'D'}, {eq_id: 'B', dept_id: 'D'}],
    departments: [{dept_id: 'D', eq_ids: ['A', 'B']}],
    schedules: ['S1','S2'].map(sched_id => ({eq_id: 'A', sched_id, template_id: 'T'})),
  };
  it('keeps all schedule references without assigning missing work', () => {
    const before = JSON.stringify(source);
    expect(auditSource(source)).toMatchObject({multiple: {A: ['S1','S2']}, unscheduled: ['B'], errors: []});
    expect(JSON.stringify(source)).toBe(before);
  });
  it('detects ambiguous codes and broken references', () => {
    const result = auditSource({...source,
      equipment: source.equipment.map(e => ({...e, qr_code: 'same'})),
      schedules: [...source.schedules, {...source.schedules[0], eq_id: 'UNKNOWN'}],
    });
    expect(result.errors).toEqual(['schedule: duplicate S1','QR: duplicate same','orphan schedule: S1']);
  });
});
