import {readFileSync} from 'node:fs';
import {auditSource} from '../shared/domain/sourceAudit';

// Read an offline projection or literal JSON arrays from a trusted snapshot.
// Do not import or execute legacy application code.
const file = process.argv[2];
if (!file) throw new Error('Expected path to seedData.ts or offline JSON export');
const raw = readFileSync(file, 'utf8');
function literal(key: string) {
  const start = raw.indexOf('export const SEED_' + key + ':');
  const offset = raw.indexOf('=', start);
  const end = raw.indexOf('\n];', offset);
  if (start < 0 || offset < 0 || end < 0) throw new Error('Missing literal array ' + key);
  return JSON.parse(raw.slice(offset + 1, end + 2)) as unknown;
}
const result = auditSource(file.endsWith('.json') ? JSON.parse(raw) : {
  equipment: literal('EQUIPMENT'), departments: literal('DEPARTMENTS'), schedules: literal('SCHEDULES'),
});
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
if (result.errors.length) process.exitCode = 1;
