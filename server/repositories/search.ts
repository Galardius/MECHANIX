import {sql, type SQL} from 'drizzle-orm';
import type {AnySQLiteColumn} from 'drizzle-orm/sqlite-core';

/**
 * Escapes SQLite LIKE wildcards (%, _) and the escape character itself (\)
 * so user-provided search strings match literal characters only.
 */
export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

/**
 * Builds a parameterized SQLite LIKE contains predicate with explicit ESCAPE '\'.
 */
export function likeContains(column: AnySQLiteColumn, term: string): SQL {
  const pattern = `%${escapeLikePattern(term)}%`;
  return sql`${column} LIKE ${pattern} ESCAPE '\\'`;
}
