import {z} from 'zod';

const id = z.string().regex(/^\S+$/);
const source = z.object({
  equipment: z.array(z.object({
    eq_id: id, dept_id: id, qr_code: z.string().optional(),
  })).min(1),
  departments: z.array(z.object({dept_id: id, eq_ids: z.array(id)})),
  schedules: z.array(z.object({sched_id: id, eq_id: id, template_id: id})),
});

export function auditSource(input: unknown) {
  const {equipment, departments, schedules} = source.parse(input);
  const errors: string[] = [];
  function unique(label: string, values: string[]) {
    const seen = new Set<string>();
    for (const value of values) {
      if (seen.has(value.toLowerCase())) errors.push(label + ': duplicate ' + value);
      seen.add(value.toLowerCase());
    }
  }
  unique('equipment', equipment.map(e => e.eq_id));
  unique('department', departments.map(d => d.dept_id));
  unique('schedule', schedules.map(s => s.sched_id));
  unique('QR', equipment.flatMap(e => e.qr_code?.trim() ? [e.qr_code.trim()] : []));
  const ids = new Set(equipment.map(e => e.eq_id));
  const byDepartment = new Map(departments.map(d => [d.dept_id, d.eq_ids]));
  const links = new Map<string, string[]>();
  for (const row of equipment) {
    if (!byDepartment.get(row.dept_id)?.includes(row.eq_id)) errors.push('department link: ' + row.eq_id);
    links.set(row.eq_id, []);
  }
  for (const dept of departments) {
    unique(dept.dept_id, dept.eq_ids);
    for (const ref of dept.eq_ids) if (!ids.has(ref)) errors.push('unknown equipment: ' + ref);
  }
  for (const schedule of schedules) {
    const targets = links.get(schedule.eq_id);
    if (!targets) errors.push('orphan schedule: ' + schedule.sched_id);
    else targets.push(schedule.sched_id);
  }
  return {
    equipment: equipment.length, departments: departments.length, schedules: schedules.length,
    unscheduled: [...links].filter(([, list]) => !list.length).map(([key]) => key),
    multiple: Object.fromEntries([...links].filter(([, list]) => list.length > 1)),
    templateReview: schedules.filter(s => s.eq_id === 'ELV-MAIN' && s.template_id === 'hoists'),
    errors,
  };
}
