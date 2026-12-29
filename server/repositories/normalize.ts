import type {BatchItem} from 'drizzle-orm/batch';
import type {MechanixDatabase} from '../db/client';

/**
 * Converts empty/whitespace-only optional text fields to SQL NULL
 * so SQLite/D1 unique indexes allow multiple empty values without colliding.
 */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isUniqueConstraintError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const causeMessage =
    err instanceof Error && err.cause instanceof Error ? err.cause.message : '';
  return /UNIQUE constraint failed/i.test(`${message} ${causeMessage}`);
}

export async function executeBatch(
  db: MechanixDatabase,
  ops: readonly BatchItem<'sqlite'>[],
): Promise<void> {
  const [first, ...rest] = ops;
  if (!first) return;
  await db.batch([first, ...rest]);
}
