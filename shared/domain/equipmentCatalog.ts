import type {
  EquipmentRecord, EquipmentFamilySummary, DepartmentLocationSummary,
} from '../types/domain';

const normalize = (s: string) => s.trim().normalize('NFC').toLowerCase();
const key = (...parts: string[]) => parts.map(encodeURIComponent).join(':');
export const familyKey = (e: EquipmentRecord) => key(e.category, e.family);
export const locationKey = ({
  location: l,
}: {
  location: Pick<EquipmentRecord['location'], 'building' | 'department' | 'floor'>;
}) => key(l.building, l.department, l.floor ?? '');

export function matchesEquipment(e: EquipmentRecord, query: string) {
  const fields = [e.eqId, e.name, e.category, e.family, e.serialNumber, e.model, e.manufacturer,
    e.assetNumber, e.qrCode, e.location.department, e.location.building, e.location.floor, e.location.room];
  const text = normalize(fields.join(' '));
  return normalize(query).split(/\s+/).every(word => text.includes(word));
}

export function lookupCode(rows: readonly EquipmentRecord[], input: string) {
  const code = normalize(input);
  if (!code) return [];
  const exact = rows.filter(e => [e.eqId, e.qrCode, e.serialNumber, e.assetNumber]
    .some(value => value && normalize(value) === code));
  return exact.length ? exact : rows.filter(e =>
    [e.eqId, e.qrCode, e.serialNumber, e.assetNumber].some(value => value && normalize(value).includes(code)));
}

export function catalogSummary(rows: readonly EquipmentRecord[]) {
  const families = new Map<string, EquipmentFamilySummary>();
  const departments = new Map<string, DepartmentLocationSummary>();
  let units = 0;
  for (const item of rows) {
    const familyId = familyKey(item);
    const family = families.get(familyId);
    families.set(familyId, {
      filterKey: familyId, familyId: item.family, name: item.family, category: item.category,
      equipmentCount: (family?.equipmentCount ?? 0) + 1,
      totalUnits: (family?.totalUnits ?? 0) + item.quantity,
    });
    const deptId = locationKey(item);
    const previous = departments.get(deptId);
    const {building, department, floor} = item.location;
    departments.set(deptId, {
      filterKey: deptId, deptId: `${building}::${department}`, building, department, floor,
      equipmentCount: (previous?.equipmentCount ?? 0) + 1,
      totalUnits: (previous?.totalUnits ?? 0) + item.quantity,
      activeCount: (previous?.activeCount ?? 0) + Number(item.status === 'active'),
    });
    units += item.quantity;
  }
  return {families: [...families.values()], departments: [...departments.values()], units};
}
