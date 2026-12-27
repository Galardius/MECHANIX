import {and, eq, gt, isNull} from 'drizzle-orm';
import {getNow} from '../../shared/domain/clock';
import {getPermissionsForRole} from '../../shared/domain/permissions';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {UserRole} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {rolePermissions, roles, sessions, units, users} from '../db/schema';
import type {PrincipalSessionResolver} from './identityProvider';

export interface SessionCookieOptions {
  readonly name: string;
  readonly secure: boolean;
  readonly maxAgeSeconds: number;
  readonly path?: string;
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

export function extractCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const pair of cookieHeader.split(';')) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

export class D1SessionResolver implements PrincipalSessionResolver {
  constructor(private readonly db: MechanixDatabase) {}

  async resolveSession(rawToken: string): Promise<AuthenticatedPrincipal | null> {
    if (!rawToken || rawToken.length < 16) {
      return null;
    }

    const tokenHash = await hashOpaqueToken(rawToken);
    const nowIso = getNow().toISOString();

    const rows = await this.db
      .select({
        sessionId: sessions.sessionId,
        sessionUnitId: sessions.unitId,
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

    const row = rows[0];
    if (!row || !row.userActive || !row.roleActive || !row.unitActive) {
      return null;
    }
    if (row.sessionUnitId !== row.unitId) {
      return null;
    }

    const dbPermRows = await this.db
      .select({permissionKey: rolePermissions.permissionKey})
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, row.roleId));

    const role = row.roleId as UserRole;
    const permissions =
      dbPermRows.length > 0
        ? dbPermRows.map((p) => p.permissionKey)
        : Array.from(getPermissionsForRole(role));

    return {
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
    };
  }
}
