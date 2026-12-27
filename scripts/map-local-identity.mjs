import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';

/**
 * Local-only, idempotent CLI utility to explicitly map an external synthetic
 * identity (provider, issuer, subject) to an existing active MECHANIX user
 * in a local SQLite/D1 database file.
 *
 * Security invariants:
 * - Local files only — strictly refuses remote flags/URLs.
 * - NEVER creates users, elevates roles, or links accounts by email.
 * - Requires an existing active `admin` actor (`--mapped-by`).
 * - Idempotent when mapped identically; fails closed (conflict) if bound to a different user.
 * - Writes an append-only `identity:mapped` audit log entry on insert.
 */

export function normalizeIssuer(raw) {
  return String(raw ?? '').trim().replace(/\/+$/, '');
}

export function validateIssuerUrl(raw) {
  const normalized = normalizeIssuer(raw);
  if (!normalized) {
    throw new Error('Missing required --issuer value.');
  }
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Invalid --issuer URL.');
  }
  if (parsed.protocol !== 'https:' || parsed.search || parsed.hash) {
    throw new Error('--issuer must be an https:// URL without query parameters or hash.');
  }
  return normalized;
}

export function parseMappingArgs(argv) {
  const out = {
    db: '',
    provider: 'clerk',
    issuer: '',
    subject: '',
    userId: '',
    mappedBy: '',
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--remote' || arg.startsWith('--remote=')) {
      throw new Error('Refusing --remote: map-local-identity.mjs operates on local SQLite files only.');
    }
    if (arg === '--dry-run') {
      out.dryRun = true;
      continue;
    }
    const next = argv[i + 1];
    if (arg === '--db') {
      out.db = String(next ?? '').trim();
      i++;
    } else if (arg === '--provider') {
      out.provider = String(next ?? '').trim();
      i++;
    } else if (arg === '--issuer') {
      out.issuer = String(next ?? '').trim();
      i++;
    } else if (arg === '--subject') {
      out.subject = String(next ?? '').trim();
      i++;
    } else if (arg === '--user-id') {
      out.userId = String(next ?? '').trim();
      i++;
    } else if (arg === '--mapped-by') {
      out.mappedBy = String(next ?? '').trim();
      i++;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!out.db) {
    throw new Error('Missing required --db <local-sqlite-file-path>.');
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(out.db)) {
    throw new Error('--db must be a local filesystem path, not a URL.');
  }
  if (!out.provider) {
    throw new Error('Missing required --provider value (e.g. clerk).');
  }
  out.issuer = validateIssuerUrl(out.issuer);
  if (!out.subject) {
    throw new Error('Missing required --subject value (e.g. user_...).');
  }
  if (!out.userId) {
    throw new Error('Missing required --user-id value of an existing active MECHANIX user.');
  }
  if (!out.mappedBy) {
    throw new Error('Missing required --mapped-by value of an existing active admin user.');
  }
  return out;
}

export function mapLocalIdentity(db, input) {
  const providerId = String(input.provider ?? '').trim();
  const issuer = validateIssuerUrl(input.issuer);
  const subject = String(input.subject ?? '').trim();
  const targetUserId = String(input.userId ?? '').trim();
  const mappedByUserId = String(input.mappedBy ?? '').trim();
  const dryRun = Boolean(input.dryRun);
  const nowIso = input.nowIso ?? new Date().toISOString();

  if (!providerId || !subject || !targetUserId || !mappedByUserId) {
    throw new Error('provider, issuer, subject, userId, and mappedBy are all required.');
  }

  const actor = db
    .prepare(
      `SELECT u.user_id, u.unit_id, u.role_id, u.is_active AS user_active, r.is_active AS role_active
       FROM users u
       INNER JOIN roles r ON r.role_id = u.role_id
       WHERE u.user_id = ?`,
    )
    .get(mappedByUserId);

  if (!actor || !actor.user_active || !actor.role_active || actor.role_id !== 'admin') {
    throw new Error('Refused: --mapped-by must reference an existing active admin user.');
  }

  const target = db
    .prepare(
      `SELECT user_id, unit_id, role_id, is_active
       FROM users
       WHERE user_id = ?`,
    )
    .get(targetUserId);

  if (!target || !target.is_active) {
    throw new Error('Refused: --user-id must reference an existing active MECHANIX user.');
  }

  const existing = db
    .prepare(
      `SELECT identity_id, user_id, provider_id, issuer, subject, is_active
       FROM user_identities
       WHERE issuer = ? AND subject = ?`,
    )
    .get(issuer, subject);

  if (existing) {
    if (existing.user_id === targetUserId && existing.provider_id === providerId && existing.is_active) {
      return {
        status: 'already_mapped',
        identityId: existing.identity_id,
        userId: existing.user_id,
        providerId: existing.provider_id,
        issuer: existing.issuer,
        dryRun,
      };
    }
    throw new Error(
      `Conflict: identity (${issuer}, ${subject}) is already bound to a different user or provider state (identity_id=${existing.identity_id}).`,
    );
  }

  const identityId = input.identityId ?? crypto.randomUUID();
  if (dryRun) {
    return {
      status: 'would_map',
      identityId,
      userId: targetUserId,
      providerId,
      issuer,
      dryRun: true,
    };
  }

  const auditId = crypto.randomUUID();
  const requestId = `local-cli-${crypto.randomUUID()}`;
  const metadataJson = JSON.stringify({
    providerId,
    issuer,
    targetUserId,
    source: 'map-local-identity.mjs',
  });

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO user_identities (
        identity_id, user_id, provider_id, issuer, subject, mapped_by_user_id, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).run(identityId, targetUserId, providerId, issuer, subject, mappedByUserId, nowIso, nowIso);

    db.prepare(
      `INSERT INTO audit_logs (
        audit_id, actor_user_id, actor_unit_id, request_id, action, resource_type, resource_id, outcome, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, 'identity:mapped', 'identity', ?, 'success', ?, ?)`,
    ).run(auditId, actor.user_id, actor.unit_id, requestId, identityId, metadataJson, nowIso);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    status: 'mapped',
    identityId,
    userId: targetUserId,
    providerId,
    issuer,
    dryRun: false,
  };
}

function runCli() {
  const args = parseMappingArgs(process.argv.slice(2));
  const dbPath = path.resolve(args.db);
  if (!fs.existsSync(dbPath)) {
    throw new Error(`Local SQLite database file not found: ${dbPath}`);
  }
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    const result = mapLocalIdentity(db, args);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    db.close();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  try {
    runCli();
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
