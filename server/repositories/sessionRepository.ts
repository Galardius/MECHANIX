import {and, eq, isNull} from 'drizzle-orm';
import type {UserRole} from '../../shared/types/domain';
import {isSha256Hex} from '../auth/session';
import type {MechanixDatabase} from '../db/client';
import {rolePermissions, roles, sessions, units, users} from '../db/schema';

export interface UserIdentityRecord {
  readonly userId: string;
  readonly username: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly identitySubject: string | null;
  readonly userActive: boolean;
  readonly roleId: UserRole;
  readonly roleActive: boolean;
  readonly unitId: string;
  readonly unitName: string;
  readonly unitActive: boolean;
}

export interface SessionRecordSummary {
  readonly sessionId: string;
  readonly userId: string;
  readonly unitId: string;
  readonly revokedAt: string | null;
}

export interface CreateSessionInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly unitId: string;
  readonly tokenHash: string;
  readonly csrfTokenHash: string;
  readonly expiresAt: string;
  readonly idleExpiresAt: string;
  readonly nowIso: string;
}

export interface RotateSessionInput extends CreateSessionInput {
  readonly previousTokenHash: string | null;
}

export interface AtomicMutationResult {
  readonly updated: boolean;
  readonly revokedCount: number;
}

/**
 * D1-backed repository for session and user-lifecycle persistence.
 * Never accepts raw session tokens or raw CSRF secrets (only lowercase SHA-256 hex digests).
 * Never deletes historical session or audit rows.
 */
export class D1SessionRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async findUserByIdentitySubject(identitySubject: string): Promise<UserIdentityRecord | null> {
    if (!identitySubject) return null;
    const rows = await this.db
      .select({
        userId: users.userId,
        username: users.username,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        identitySubject: users.identitySubject,
        userActive: users.isActive,
        roleId: roles.roleId,
        roleActive: roles.isActive,
        unitId: units.unitId,
        unitName: units.name,
        unitActive: units.isActive,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .innerJoin(units, eq(users.unitId, units.unitId))
      .where(eq(users.identitySubject, identitySubject))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return {...row, roleId: row.roleId as UserRole};
  }

  async findUserById(userId: string): Promise<UserIdentityRecord | null> {
    const rows = await this.db
      .select({
        userId: users.userId,
        username: users.username,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        identitySubject: users.identitySubject,
        userActive: users.isActive,
        roleId: roles.roleId,
        roleActive: roles.isActive,
        unitId: units.unitId,
        unitName: units.name,
        unitActive: units.isActive,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .innerJoin(units, eq(users.unitId, units.unitId))
      .where(eq(users.userId, userId))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return {...row, roleId: row.roleId as UserRole};
  }

  async getPermissionsForRoleFromDb(roleId: string): Promise<readonly string[]> {
    const rows = await this.db
      .select({permissionKey: rolePermissions.permissionKey})
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId));
    return rows.map((r) => r.permissionKey);
  }

  async findActiveUnit(unitId: string): Promise<{unitId: string; name: string; isActive: boolean} | null> {
    const rows = await this.db
      .select({unitId: units.unitId, name: units.name, isActive: units.isActive})
      .from(units)
      .where(eq(units.unitId, unitId))
      .limit(1);
    return rows[0] ?? null;
  }

  async findActiveRole(roleId: string): Promise<{roleId: string; isActive: boolean} | null> {
    const rows = await this.db
      .select({roleId: roles.roleId, isActive: roles.isActive})
      .from(roles)
      .where(eq(roles.roleId, roleId))
      .limit(1);
    return rows[0] ?? null;
  }

  async findSessionSummaryById(sessionId: string): Promise<SessionRecordSummary | null> {
    const rows = await this.db
      .select({
        sessionId: sessions.sessionId,
        userId: sessions.userId,
        unitId: sessions.unitId,
        revokedAt: sessions.revokedAt,
      })
      .from(sessions)
      .where(eq(sessions.sessionId, sessionId))
      .limit(1);
    return rows[0] ?? null;
  }

  private assertValidHashes(tokenHash: string, csrfTokenHash: string): void {
    if (!isSha256Hex(tokenHash) || !isSha256Hex(csrfTokenHash)) {
      throw new Error('Session and CSRF token hashes must be 64-character lowercase SHA-256 hex digests.');
    }
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    this.assertValidHashes(input.tokenHash, input.csrfTokenHash);
    await this.db.insert(sessions).values({
      sessionId: input.sessionId,
      userId: input.userId,
      unitId: input.unitId,
      tokenHash: input.tokenHash,
      csrfTokenHash: input.csrfTokenHash,
      expiresAt: input.expiresAt,
      idleExpiresAt: input.idleExpiresAt,
      revokedAt: null,
      lastSeenAt: input.nowIso,
      createdAt: input.nowIso,
    });
  }

  /**
   * Atomically revokes any prior matching session and creates a new session (session fixation protection).
   */
  async rotateSession(input: RotateSessionInput): Promise<{revokedSessionId: string | null}> {
    this.assertValidHashes(input.tokenHash, input.csrfTokenHash);
    if (input.previousTokenHash && isSha256Hex(input.previousTokenHash)) {
      const [revokedRows] = await this.db.batch([
        this.db
          .update(sessions)
          .set({revokedAt: input.nowIso})
          .where(and(eq(sessions.tokenHash, input.previousTokenHash), isNull(sessions.revokedAt)))
          .returning({sessionId: sessions.sessionId}),
        this.db.insert(sessions).values({
          sessionId: input.sessionId,
          userId: input.userId,
          unitId: input.unitId,
          tokenHash: input.tokenHash,
          csrfTokenHash: input.csrfTokenHash,
          expiresAt: input.expiresAt,
          idleExpiresAt: input.idleExpiresAt,
          revokedAt: null,
          lastSeenAt: input.nowIso,
          createdAt: input.nowIso,
        }),
      ]);
      return {revokedSessionId: revokedRows[0]?.sessionId ?? null};
    }

    await this.createSession(input);
    return {revokedSessionId: null};
  }

  async revokeSessionById(sessionId: string, revokedAtIso: string): Promise<boolean> {
    const rows = await this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso})
      .where(and(eq(sessions.sessionId, sessionId), isNull(sessions.revokedAt)))
      .returning({sessionId: sessions.sessionId});
    return rows.length > 0;
  }

  async revokeSessionByTokenHash(
    tokenHash: string,
    revokedAtIso: string,
  ): Promise<{sessionId: string; userId: string; unitId: string} | null> {
    if (!isSha256Hex(tokenHash)) return null;
    const rows = await this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso})
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)))
      .returning({
        sessionId: sessions.sessionId,
        userId: sessions.userId,
        unitId: sessions.unitId,
      });
    return rows[0] ?? null;
  }

  async revokeAllUserSessions(userId: string, revokedAtIso: string): Promise<number> {
    const rows = await this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso})
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({sessionId: sessions.sessionId});
    return rows.length;
  }

  /**
   * Atomically deactivates a user and revokes all active sessions for that user.
   * Preserves historical session and audit records.
   */
  async deactivateUserAndRevokeSessions(
    userId: string,
    nowIso: string,
  ): Promise<AtomicMutationResult> {
    const [updatedUsers, revokedSessions] = await this.db.batch([
      this.db
        .update(users)
        .set({isActive: false, updatedAt: nowIso})
        .where(eq(users.userId, userId))
        .returning({userId: users.userId}),
      this.db
        .update(sessions)
        .set({revokedAt: nowIso})
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
        .returning({sessionId: sessions.sessionId}),
    ]);
    return {
      updated: updatedUsers.length > 0,
      revokedCount: revokedSessions.length,
    };
  }

  /**
   * Atomically reassigns a user to another unit and revokes all active sessions.
   * Preserves historical sessions.unit_id records untouched (no history rewrite).
   */
  async reassignUserUnitAndRevokeSessions(
    userId: string,
    newUnitId: string,
    nowIso: string,
  ): Promise<AtomicMutationResult> {
    const [updatedUsers, revokedSessions] = await this.db.batch([
      this.db
        .update(users)
        .set({unitId: newUnitId, updatedAt: nowIso})
        .where(eq(users.userId, userId))
        .returning({userId: users.userId}),
      this.db
        .update(sessions)
        .set({revokedAt: nowIso})
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
        .returning({sessionId: sessions.sessionId}),
    ]);
    return {
      updated: updatedUsers.length > 0,
      revokedCount: revokedSessions.length,
    };
  }

  /**
   * Atomically changes a user's role and revokes all active sessions so stale permissions cannot persist.
   */
  async changeUserRoleAndRevokeSessions(
    userId: string,
    newRoleId: string,
    nowIso: string,
  ): Promise<AtomicMutationResult> {
    const [updatedUsers, revokedSessions] = await this.db.batch([
      this.db
        .update(users)
        .set({roleId: newRoleId, updatedAt: nowIso})
        .where(eq(users.userId, userId))
        .returning({userId: users.userId}),
      this.db
        .update(sessions)
        .set({revokedAt: nowIso})
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
        .returning({sessionId: sessions.sessionId}),
    ]);
    return {
      updated: updatedUsers.length > 0,
      revokedCount: revokedSessions.length,
    };
  }
}
