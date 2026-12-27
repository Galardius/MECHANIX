import type {D1Database} from '@cloudflare/workers-types';
import {drizzle, type DrizzleD1Database} from 'drizzle-orm/d1';
import * as schema from './schema';

export type MechanixDatabase = DrizzleD1Database<typeof schema>;

export function createDatabase(d1: D1Database): MechanixDatabase {
  return drizzle(d1, {schema});
}
