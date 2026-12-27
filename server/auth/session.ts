import {and, eq, exists, gt, isNull, lt, sql} from 'drizzle-orm';
import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {UserRole} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {rolePermissions, roles, sessions, units, users} from '../db/schema';
import type {PrincipalSessionResolver} from './identityProvider';

export const DEFAULT_SESSION_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const DEFAULT_SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const DEFAULT_SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

export interface SessionCookieOptions {
  readonly name: string;
  readonly secure: boolean;
  readonly maxAgeSeconds: number;
  readonly path?: string;
}

export interface SessionResolverOptions {
  /** Sliding idle timeout window in milliseconds (clamped by absolute expires_at). */
  readonly idleTimeoutMs?: number;
  /** Minimum elapsed interval before updating last_seen_at/idle_expires_at in DB. */
  readonly touchIntervalMs?: number;
}

export interface ResolvedSession {
  readonly principal: AuthenticatedPrincipal;
  /** Server-only SHA-256 hex digest from sessions.csrf_token_hash; never return to clients. */
  readonly csrfTokenHash: string;
}

/**
 * Generates a cryptographically strong URL-safe opaque token using Web Crypto CSPRNG.
 * Compatible with Cloudflare Workers, Bun, and Node without importing node:crypto.
 */
export function generateOpaqueToken(byteLength = 32): string {
  if (!Number.isInteger(byteLength) || byteLength < 16 || byteLength > 128) {
    throw new RangeError('byteLength must be an integer between 16 and 128.');
  }
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Computes lowercase hex SHA-256 hash using Web Crypto API (Workers + Bun + Node compatible).
 * Raw session tokens are never stored in D1.
 */
export async function hashOpaqueToken(rawToken: string): Promise<string> {
  const bytes = new TextEncoder().encode(rawToken);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isSha256Hex(value: string): boolean {
  return SHA256_HEX_PATTERN.test(value);
}

/**
 * Constant-time comparison for fixed-length lowercase SHA-256 hex digests.
 * Uses Cloudflare Workers' crypto.subtle.timingSafeEqual when available, with a pure
 * constant-time byte XOR fallback compatible with Node and Bun without node:crypto.
 */
export function timingSafeEqualHex(expectedHex: string, actualHex: string): boolean {
  if (!isSha256Hex(expectedHex) || !isSha256Hex(actualHex)) {
    return false;
  }
  const encoder = new TextEncoder();
  const expectedBytes = encoder.encode(expectedHex);
  const actualBytes = encoder.encode(actualHex);
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: BufferSource, b: BufferSource) => boolean;
  };
  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(expectedBytes, actualBytes);
  }
  let diff = 0;
  for (let i = 0; i < expectedBytes.length; i++) {
    diff |= expectedBytes[i] ^ actualBytes[i];
  }
  return diff === 0;
}

export function serializeSessionCookie(rawToken: string, options: SessionCookieOptions): string {
  const parts = [
    `${options.name}=${encodeURIComponent(rawToken)}`,
    `Path=${options.path ?? '/'}`,
    `Max-Age=${options.maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (options.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function serializeClearSessionCookie(name: string, secure: boolean): string {
  const parts = [`${name}=`, 'Path=/', 'Max-Age=0', 'HttpOnly', 'SameSite=Lax'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Serializes the session-bound CSRF cookie (readable by JS so the SPA can echo it in
 * X-CSRF-Token; validated server-side against sessions.csrf_token_hash).
 */
export function serializeCsrfCookie(rawCsrfToken: string, options: SessionCookieOptions): string {
  const parts = [
    `${options.name}=${encodeURIComponent(rawCsrfToken)}`,
    `Path=${options.path ?? '/'}`,
    `Max-Age=${options.maxAgeSeconds}`,
    'SameSite=Lax',
  ];
  if (options.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function serializeClearCsrfCookie(name: string, secure: boolean): string {
  const parts = [`${name}=`, 'Path=/', 'Max-Age=0', 'SameSite=Lax'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function extractCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const pair of cookieHeader.split(';')) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      const raw = pair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export class D1SessionResolver implements PrincipalSessionResolver {
  private readonly idleTimeoutMs: number;
  private readonly touchIntervalMs: number;

  constructor(
    private readonly db: MechanixDatabase,
    options: SessionResolverOptions = {},
  ) {
    const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_SESSION_IDLE_TIMEOUT_MS;
    const touchIntervalMs = options.touchIntervalMs ?? DEFAULT_SESSION_TOUCH_INTERVAL_MS;
    if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0) {
      throw new RangeError('idleTimeoutMs must be a positive finite number.');
    }
    if (!Number.isFinite(touchIntervalMs) || touchIntervalMs < 0) {
      throw new RangeError('touchIntervalMs must be a non-negative finite number.');
    }
    this.idleTimeoutMs = idleTimeoutMs;
    this.touchIntervalMs = touchIntervalMs;
  }

  async resolveSession(rawToken: string): Promise<AuthenticatedPrincipal | null> {
    const resolved = await this.resolveAuthenticatedSession(rawToken);
    return resolved ? resolved.principal : null;
  }

  private async queryActiveSessionRow(tokenHash: string, nowIso: string) {
    const rows = await this.db
      .select({
        sessionId: sessions.sessionId,
        sessionUnitId: sessions.unitId,
        csrfTokenHash: sessions.csrfTokenHash,
        expiresAt: sessions.expiresAt,
        idleExpiresAt: sessions.idleExpiresAt,
        lastSeenAt: sessions.lastSeenAt,
        userId: users.userId,
        username: users.username,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        userActive: users.isActive,
        roleId: roles.roleId,
        roleActive: roles.isActive,
        unitId: units.unitId,
        unitName: units.name,
        unitActive: units.isActive,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.userId))
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .innerJoin(units, eq(users.unitId, units.unitId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, nowIso),
          gt(sessions.idleExpiresAt, nowIso),
        ),
      )
      .limit(1);

    return rows[0] ?? null;
  }

  async resolveAuthenticatedSession(rawToken: string): Promise<ResolvedSession | null> {
    if (!rawToken || rawToken.length < 16) {
      return null;
    }

    const tokenHash = await hashOpaqueToken(rawToken);
    const now = getNow();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();

    let row = await this.queryActiveSessionRow(tokenHash, nowIso);
    if (!row || !row.userActive || !row.roleActive || !row.unitActive) {
      return null;
    }
    if (row.sessionUnitId !== row.unitId) {
      return null;
    }

    const expiresMs = Date.parse(row.expiresAt);
    const idleExpiresMs = Date.parse(row.idleExpiresAt);
    if (
      Number.isNaN(expiresMs) ||
      Number.isNaN(idleExpiresMs) ||
      expiresMs <= nowMs ||
      idleExpiresMs <= nowMs
    ) {
      return null;
    }

    const lastSeenMs = Date.parse(row.lastSeenAt);
    const shouldTouch =
      Number.isNaN(lastSeenMs) || nowMs - lastSeenMs >= this.touchIntervalMs;

    if (shouldTouch) {
      // Never extend idle_expires_at past the absolute session expiration (expires_at).
      const nextIdleMs = Math.min(nowMs + this.idleTimeoutMs, expiresMs);
      const nextIdleIso = new Date(nextIdleMs).toISOString();

      // Atomically revalidate session, user, role, unit, and expected bindings inside UPDATE,
      // and prevent concurrent refreshes from regressing last_seen_at or idle_expires_at.
      const activePrincipalExists = this.db
        .select({ok: sql`1`})
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.roleId))
        .innerJoin(units, eq(users.unitId, units.unitId))
        .where(
          and(
            eq(users.userId, sessions.userId),
            eq(users.unitId, sessions.unitId),
            eq(users.roleId, row.roleId),
            eq(users.isActive, true),
            eq(roles.isActive, true),
            eq(units.isActive, true),
          ),
        );

      const updated = await this.db
        .update(sessions)
        .set({
          lastSeenAt: sql`CASE WHEN ${sessions.lastSeenAt} < ${nowIso} THEN ${nowIso} ELSE ${sessions.lastSeenAt} END`,
          idleExpiresAt: sql`MIN(${sessions.expiresAt}, CASE WHEN ${sessions.idleExpiresAt} < ${nextIdleIso} THEN ${nextIdleIso} ELSE ${sessions.idleExpiresAt} END)`,
        })
        .where(
          and(
            eq(sessions.sessionId, row.sessionId),
            eq(sessions.userId, row.userId),
            eq(sessions.unitId, row.unitId),
            eq(sessions.tokenHash, tokenHash),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, nowIso),
            gt(sessions.idleExpiresAt, nowIso),
            lt(sessions.lastSeenAt, nowIso),
            exists(activePrincipalExists),
          ),
        )
        .returning({sessionId: sessions.sessionId});

      if (updated.length === 0) {
        // Either a concurrent refresh already advanced last_seen_at >= nowIso, OR the session /
        // user / role / unit was invalidated between SELECT and UPDATE. Re-read to distinguish cleanly.
        const rechecked = await this.queryActiveSessionRow(tokenHash, nowIso);
        if (
          !rechecked ||
          rechecked.sessionId !== row.sessionId ||
          rechecked.userId !== row.userId ||
          rechecked.unitId !== row.unitId ||
          rechecked.sessionUnitId !== rechecked.unitId ||
          rechecked.roleId !== row.roleId ||
          !rechecked.userActive ||
          !rechecked.roleActive ||
          !rechecked.unitActive
        ) {
          return null;
        }
        const recheckedLastSeenMs = Date.parse(rechecked.lastSeenAt);
        const recheckedExpiresMs = Date.parse(rechecked.expiresAt);
        const recheckedIdleMs = Date.parse(rechecked.idleExpiresAt);
        if (
          Number.isNaN(recheckedExpiresMs) ||
          Number.isNaN(recheckedIdleMs) ||
          recheckedExpiresMs <= nowMs ||
          recheckedIdleMs <= nowMs ||
          Number.isNaN(recheckedLastSeenMs) ||
          recheckedLastSeenMs < nowMs
        ) {
          return null;
        }
        row = rechecked;
      }
    }

    const dbPermRows = await this.db
      .select({permissionKey: rolePermissions.permissionKey})
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, row.roleId));

    const role = row.roleId as UserRole;
    const permissions = dbPermRows.map((p) => p.permissionKey);

    return {
      principal: {
        userId: row.userId,
        username: row.username,
        fullName: row.fullName,
        role,
        unitId: row.unitId,
        unitName: row.unitName,
        email: row.email,
        phone: row.phone,
        sessionId: row.sessionId,
        permissions,
      },
      csrfTokenHash: row.csrfTokenHash,
    };
  }
}
