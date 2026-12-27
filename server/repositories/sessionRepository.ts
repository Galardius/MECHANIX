import {and, eq, isNotNull, isNull, ne, or} from 'drizzle-orm';
import type {UserRole} from '../../shared/types/domain';
import {normalizeIssuer} from '../auth/identityProvider';
import {isSha256Hex} from '../auth/session';
import type {MechanixDatabase} from '../db/client';
import {rolePermissions, roles, sessions, units, userIdentities, users} from '../db/schema';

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

export interface IdentityLookupKey {
  readonly providerId: string;
  readonly issuer: string;
  readonly subject: string;
}

export interface UserIdentityMappingSummary {
  readonly identityId: string;
  readonly userId: string;
  readonly providerId: string;
  readonly issuer: string;
  readonly subject: string;
  readonly mappedByUserId: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MapUserIdentityInput {
  readonly identityId: string;
  readonly userId: string;
  readonly providerId: string;
  readonly issuer: string;
  readonly subject: string;
  readonly mappedByUserId: string;
  readonly nowIso: string;
}

export interface SessionRecordSummary {
  readonly sessionId: string;
  readonly userId: string;
  readonly unitId: string;
  readonly revokedAt: string | null;
  readonly revocationReason: string | null;
}

export interface CreateSessionInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly unitId: string;
  readonly tokenHash: string;
  readonly csrfTokenHash: string;
  readonly identityProviderId?: string | null;
  readonly identityIssuer?: string | null;
  readonly providerSessionHash?: string | null;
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
 * D1-backed repository for provider-scoped identity mappings, sessions, and user lifecycle.
 * Never accepts raw session tokens, raw CSRF secrets, or raw IdP tokens/credentials
 * (only lowercase SHA-256 hex digests). Never deletes historical session or audit rows.
 */
export class D1SessionRepository {
  constructor(private readonly db: MechanixDatabase) {}

  /**
   * Resolves an internal MECHANIX user strictly via an active provider-scoped mapping
   * in `user_identities` (`provider_id`, normalized `issuer`, `subject`).
   * Never links automatically by email and never falls back to legacy subject-only lookups.
   */
  async findUserByIdentity(key: IdentityLookupKey): Promise<UserIdentityRecord | null> {
    const providerId = key.providerId.trim();
    const issuer = normalizeIssuer(key.issuer);
    const subject = key.subject.trim();
    if (!providerId || !issuer || !subject) return null;

    const rows = await this.db
      .select({
        userId: users.userId,
        username: users.username,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        identitySubject: userIdentities.subject,
        userActive: users.isActive,
        roleId: roles.roleId,
        roleActive: roles.isActive,
        unitId: units.unitId,
        unitName: units.name,
        unitActive: units.isActive,
      })
      .from(userIdentities)
      .innerJoin(users, eq(userIdentities.userId, users.userId))
      .innerJoin(roles, eq(users.roleId, roles.roleId))
      .innerJoin(units, eq(users.unitId, units.unitId))
      .where(
        and(
          eq(userIdentities.providerId, providerId),
          eq(userIdentities.issuer, issuer),
          eq(userIdentities.subject, subject),
          eq(userIdentities.isActive, true),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return {...row, roleId: row.roleId as UserRole};
  }

  async findIdentityMappingByIssuerSubject(
    issuer: string,
    subject: string,
  ): Promise<UserIdentityMappingSummary | null> {
    const normalizedIssuer = normalizeIssuer(issuer);
    const trimmedSubject = subject.trim();
    if (!normalizedIssuer || !trimmedSubject) return null;
    const rows = await this.db
      .select({
        identityId: userIdentities.identityId,
        userId: userIdentities.userId,
        providerId: userIdentities.providerId,
        issuer: userIdentities.issuer,
        subject: userIdentities.subject,
        mappedByUserId: userIdentities.mappedByUserId,
        isActive: userIdentities.isActive,
        createdAt: userIdentities.createdAt,
        updatedAt: userIdentities.updatedAt,
      })
      .from(userIdentities)
      .where(
        and(
          eq(userIdentities.issuer, normalizedIssuer),
          eq(userIdentities.subject, trimmedSubject),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async findIdentityMappingById(identityId: string): Promise<UserIdentityMappingSummary | null> {
    const rows = await this.db
      .select({
        identityId: userIdentities.identityId,
        userId: userIdentities.userId,
        providerId: userIdentities.providerId,
        issuer: userIdentities.issuer,
        subject: userIdentities.subject,
        mappedByUserId: userIdentities.mappedByUserId,
        isActive: userIdentities.isActive,
        createdAt: userIdentities.createdAt,
        updatedAt: userIdentities.updatedAt,
      })
      .from(userIdentities)
      .where(eq(userIdentities.identityId, identityId))
      .limit(1);
    return rows[0] ?? null;
  }

  async mapUserIdentity(input: MapUserIdentityInput): Promise<void> {
    await this.db.insert(userIdentities).values({
      identityId: input.identityId,
      userId: input.userId,
      providerId: input.providerId.trim(),
      issuer: normalizeIssuer(input.issuer),
      subject: input.subject.trim(),
      mappedByUserId: input.mappedByUserId,
      isActive: true,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    });
  }

  async revokeUserIdentityAndSessions(input: {
    readonly identityId: string;
    readonly userId: string;
    readonly providerId: string;
    readonly issuer: string;
    readonly nowIso: string;
    readonly reason: string;
  }): Promise<AtomicMutationResult> {
    const normalizedIssuer = normalizeIssuer(input.issuer);
    const [updatedMappings, revokedSessions] = await this.db.batch([
      this.db
        .update(userIdentities)
        .set({isActive: false, updatedAt: input.nowIso})
        .where(and(eq(userIdentities.identityId, input.identityId), eq(userIdentities.isActive, true)))
        .returning({identityId: userIdentities.identityId}),
      this.db
        .update(sessions)
        .set({revokedAt: input.nowIso, revocationReason: input.reason})
        .where(
          and(
            eq(sessions.userId, input.userId),
            eq(sessions.identityProviderId, input.providerId.trim()),
            eq(sessions.identityIssuer, normalizedIssuer),
            isNull(sessions.revokedAt),
          ),
        )
        .returning({sessionId: sessions.sessionId}),
    ]);
    return {
      updated: updatedMappings.length > 0,
      revokedCount: revokedSessions.length,
    };
  }

  /**
   * Returns true if the given provider session hash was previously revoked for a
   * non-rotation reason (logout, admin revocation, provider revocation, deactivation,
   * role change, unit reassignment). Prevents silent recreation from an unchanged IdP session.
   */
  async hasRevokedProviderSession(
    userId: string,
    providerSessionHash: string,
  ): Promise<boolean> {
    if (!isSha256Hex(providerSessionHash)) {
      return false;
    }
    const rows = await this.db
      .select({sessionId: sessions.sessionId})
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          eq(sessions.providerSessionHash, providerSessionHash),
          isNotNull(sessions.revokedAt),
          or(isNull(sessions.revocationReason), ne(sessions.revocationReason, 'rotated')),
        ),
      )
      .limit(1);
    return rows.length > 0;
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
        revocationReason: sessions.revocationReason,
      })
      .from(sessions)
      .where(eq(sessions.sessionId, sessionId))
      .limit(1);
    return rows[0] ?? null;
  }

  private assertValidHashes(
    tokenHash: string,
    csrfTokenHash: string,
    providerSessionHash?: string | null,
  ): void {
    if (!isSha256Hex(tokenHash) || !isSha256Hex(csrfTokenHash)) {
      throw new Error('Session and CSRF token hashes must be 64-character lowercase SHA-256 hex digests.');
    }
    if (providerSessionHash && !isSha256Hex(providerSessionHash)) {
      throw new Error('Provider session hash must be a 64-character lowercase SHA-256 hex digest.');
    }
  }

  async createSession(input: CreateSessionInput): Promise<void> {
    this.assertValidHashes(input.tokenHash, input.csrfTokenHash, input.providerSessionHash);
    await this.db.insert(sessions).values({
      sessionId: input.sessionId,
      userId: input.userId,
      unitId: input.unitId,
      tokenHash: input.tokenHash,
      csrfTokenHash: input.csrfTokenHash,
      identityProviderId: input.identityProviderId ?? null,
      identityIssuer: input.identityIssuer ? normalizeIssuer(input.identityIssuer) : null,
      providerSessionHash: input.providerSessionHash ?? null,
      revocationReason: null,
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
    this.assertValidHashes(input.tokenHash, input.csrfTokenHash, input.providerSessionHash);
    if (input.previousTokenHash && isSha256Hex(input.previousTokenHash)) {
      const [revokedRows] = await this.db.batch([
        this.db
          .update(sessions)
          .set({revokedAt: input.nowIso, revocationReason: 'rotated'})
          .where(and(eq(sessions.tokenHash, input.previousTokenHash), isNull(sessions.revokedAt)))
          .returning({sessionId: sessions.sessionId}),
        this.db.insert(sessions).values({
          sessionId: input.sessionId,
          userId: input.userId,
          unitId: input.unitId,
          tokenHash: input.tokenHash,
          csrfTokenHash: input.csrfTokenHash,
          identityProviderId: input.identityProviderId ?? null,
          identityIssuer: input.identityIssuer ? normalizeIssuer(input.identityIssuer) : null,
          providerSessionHash: input.providerSessionHash ?? null,
          revocationReason: null,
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

  async revokeSessionById(
    sessionId: string,
    revokedAtIso: string,
    reason = 'admin_revocation',
  ): Promise<boolean> {
    const rows = await this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso, revocationReason: reason})
      .where(and(eq(sessions.sessionId, sessionId), isNull(sessions.revokedAt)))
      .returning({sessionId: sessions.sessionId});
    return rows.length > 0;
  }

  async revokeSessionByTokenHash(
    tokenHash: string,
    revokedAtIso: string,
    reason = 'logout',
  ): Promise<{sessionId: string; userId: string; unitId: string} | null> {
    if (!isSha256Hex(tokenHash)) return null;
    const rows = await this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso, revocationReason: reason})
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)))
      .returning({
        sessionId: sessions.sessionId,
        userId: sessions.userId,
        unitId: sessions.unitId,
      });
    return rows[0] ?? null;
  }

  async revokeSessionsByProviderSessionHash(
    providerSessionHash: string,
    revokedAtIso: string,
    reason = 'provider_revoked',
  ): Promise<{sessionId: string; userId: string; unitId: string}[]> {
    if (!isSha256Hex(providerSessionHash)) return [];
    return this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso, revocationReason: reason})
      .where(and(eq(sessions.providerSessionHash, providerSessionHash), isNull(sessions.revokedAt)))
      .returning({
        sessionId: sessions.sessionId,
        userId: sessions.userId,
        unitId: sessions.unitId,
      });
  }

  async revokeAllUserSessions(
    userId: string,
    revokedAtIso: string,
    reason = 'admin_revoke_all',
  ): Promise<number> {
    const rows = await this.db
      .update(sessions)
      .set({revokedAt: revokedAtIso, revocationReason: reason})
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
        .set({revokedAt: nowIso, revocationReason: 'user_deactivated'})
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
        .set({revokedAt: nowIso, revocationReason: 'unit_reassigned'})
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
        .set({revokedAt: nowIso, revocationReason: 'role_changed'})
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
        .returning({sessionId: sessions.sessionId}),
    ]);
    return {
      updated: updatedUsers.length > 0,
      revokedCount: revokedSessions.length,
    };
  }
}
