import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {UserRole} from '../../shared/types/domain';
import {
  normalizeIssuer,
  type AuthenticationRequest,
  type IdentityProvider,
} from '../auth/identityProvider';
import {
  D1SessionResolver,
  DEFAULT_SESSION_ABSOLUTE_TIMEOUT_MS,
  DEFAULT_SESSION_IDLE_TIMEOUT_MS,
  generateOpaqueToken,
  hashOpaqueToken,
  serializeClearCsrfCookie,
  serializeClearSessionCookie,
  serializeCsrfCookie,
  serializeSessionCookie,
  type ResolvedSession,
} from '../auth/session';
import {
  DEFAULT_CSRF_COOKIE_NAME,
  DEFAULT_SESSION_COOKIE_NAME,
  type AppEnvironment,
} from '../env';
import {ApiError} from '../errors';
import type {D1SessionRepository} from '../repositories/sessionRepository';
import type {AuditService} from './auditService';

export interface AuthServiceOptions {
  readonly appEnv: AppEnvironment;
  readonly absoluteTimeoutMs?: number;
  readonly idleTimeoutMs?: number;
  readonly touchIntervalMs?: number;
  readonly sessionCookieName?: string;
  readonly csrfCookieName?: string;
  /** Defaults to true outside explicit development/test environments. */
  readonly cookieSecure?: boolean;
}

export interface IssuedAuthSession {
  readonly principal: AuthenticatedPrincipal;
  readonly sessionId: string;
  readonly rawSessionToken: string;
  readonly rawCsrfToken: string;
  readonly expiresAt: string;
  readonly idleExpiresAt: string;
  readonly rotatedFromSessionId: string | null;
  readonly cookies: {
    readonly sessionCookie: string;
    readonly csrfCookie: string;
  };
}

export interface AuthenticateInput {
  readonly requestId: string;
  readonly provider: IdentityProvider;
  readonly credentials: AuthenticationRequest;
  readonly previousRawSessionToken?: string | null;
}

export interface LogoutInput {
  readonly requestId: string;
  readonly rawSessionToken: string | null;
}

export interface LogoutResult {
  readonly revoked: boolean;
  readonly revokedSessionId: string | null;
  readonly clearCookies: readonly string[];
}

export interface RevokeSessionInput {
  readonly requestId: string;
  readonly actor: AuthenticatedPrincipal;
  readonly targetSessionId: string;
}

export interface RevokeAllSessionsInput {
  readonly requestId: string;
  readonly actor: AuthenticatedPrincipal;
  readonly targetUserId: string;
}

export interface UserLifecycleInput {
  readonly requestId: string;
  readonly actor: AuthenticatedPrincipal;
  readonly targetUserId: string;
}

/**
 * Provider-independent server-side authentication and session lifecycle service.
 * Strictly separates identity verification (IdentityProvider) from DB-driven authorization
 * and enforces atomic session invalidation across user, role, and unit lifecycle changes.
 * Never logs or persists raw session tokens, CSRF secrets, or provider credentials.
 */
export class AuthService {
  private readonly appEnv: AppEnvironment;
  private readonly absoluteTimeoutMs: number;
  private readonly idleTimeoutMs: number;
  private readonly sessionCookieName: string;
  private readonly csrfCookieName: string;
  private readonly cookieSecure: boolean;

  constructor(
    private readonly sessions: D1SessionRepository,
    private readonly resolver: D1SessionResolver,
    private readonly audit: AuditService,
    options: AuthServiceOptions,
  ) {
    this.appEnv = options.appEnv;
    const absoluteTimeoutMs = options.absoluteTimeoutMs ?? DEFAULT_SESSION_ABSOLUTE_TIMEOUT_MS;
    const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_SESSION_IDLE_TIMEOUT_MS;
    if (!Number.isFinite(absoluteTimeoutMs) || absoluteTimeoutMs <= 0) {
      throw new RangeError('absoluteTimeoutMs must be a positive finite number.');
    }
    if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0) {
      throw new RangeError('idleTimeoutMs must be a positive finite number.');
    }
    this.absoluteTimeoutMs = absoluteTimeoutMs;
    this.idleTimeoutMs = Math.min(idleTimeoutMs, absoluteTimeoutMs);
    this.sessionCookieName = options.sessionCookieName ?? DEFAULT_SESSION_COOKIE_NAME;
    this.csrfCookieName = options.csrfCookieName ?? DEFAULT_CSRF_COOKIE_NAME;
    this.cookieSecure =
      options.cookieSecure ?? (options.appEnv !== 'development' && options.appEnv !== 'test');
  }

  private assertProviderAllowed(provider: IdentityProvider): void {
    if (
      (provider.isTestOnly || provider.kind === 'test') &&
      this.appEnv !== 'test'
    ) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'ספק זהות לבדיקות אינו מורשה בסביבה זו.',
      );
    }
  }

  private assertUserManagerAccess(
    actor: AuthenticatedPrincipal,
    targetUnitId: string,
    requireAdminForCrossUnit = true,
  ): void {
    const hasManagePermission = actor.permissions.includes('manage_users_and_base_data');
    if (!hasManagePermission) {
      throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה לבצע פעולה זו.');
    }
    if (requireAdminForCrossUnit && targetUnitId !== actor.unitId && actor.role !== 'admin') {
      throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה לנהל משתמשים או מושבים של יחידה אחרת.');
    }
  }

  async resolveCurrentSession(rawSessionToken: string | null): Promise<ResolvedSession | null> {
    if (!rawSessionToken) return null;
    return this.resolver.resolveAuthenticatedSession(rawSessionToken);
  }

  async authenticateWithProvider(input: AuthenticateInput): Promise<IssuedAuthSession> {
    if (
      (input.provider.isTestOnly || input.provider.kind === 'test') &&
      this.appEnv !== 'test'
    ) {
      await this.audit.record({
        actorUserId: null,
        actorUnitId: null,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'identity_provider',
        resourceId: input.provider.providerId,
        outcome: 'denied',
        metadata: {providerId: input.provider.providerId, reason: 'provider_forbidden'},
      });
      this.assertProviderAllowed(input.provider);
    }

    let verification;
    try {
      verification = input.provider.authenticate
        ? await input.provider.authenticate(input.credentials)
        : await input.provider.verifyCredentials({
            username: input.credentials.username ?? '',
            secret: input.credentials.secret ?? '',
          });
    } catch {
      await this.audit.record({
        actorUserId: null,
        actorUnitId: null,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'identity_provider',
        resourceId: input.provider.providerId,
        outcome: 'error',
        metadata: {providerId: input.provider.providerId, reason: 'provider_unavailable'},
      });
      throw new ApiError(503, 'INTERNAL_ERROR', 'שירות אימות הזהות אינו זמין כעת.');
    }

    if (!verification.ok) {
      await this.audit.record({
        actorUserId: null,
        actorUnitId: null,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'identity_provider',
        resourceId: input.provider.providerId,
        outcome: verification.reason === 'provider_unavailable' ? 'error' : 'denied',
        metadata: {providerId: input.provider.providerId, reason: verification.reason},
      });
      if (verification.reason === 'provider_unavailable') {
        throw new ApiError(503, 'INTERNAL_ERROR', 'שירות אימות הזהות אינו זמין כעת.');
      }
      throw new ApiError(401, 'UNAUTHORIZED', 'אימות הזהות נכשל.');
    }

    // Separate identity from authorization: require explicit provider-scoped mapping (no email auto-link).
    const providerId = verification.providerId?.trim() ?? '';
    const issuer = verification.issuer ? normalizeIssuer(verification.issuer) : '';
    const declaredIssuer = input.provider.issuer ? normalizeIssuer(input.provider.issuer) : null;
    if (!providerId || !issuer || (declaredIssuer && issuer !== declaredIssuer)) {
      await this.audit.record({
        actorUserId: null,
        actorUnitId: null,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'identity',
        resourceId: null,
        outcome: 'denied',
        metadata: {providerId: input.provider.providerId, reason: 'identity_unmapped'},
      });
      throw new ApiError(401, 'UNAUTHORIZED', 'אימות הזהות נכשל.');
    }

    const user = await this.sessions.findUserByIdentity({
      providerId,
      issuer,
      subject: verification.identitySubject,
    });
    if (!user) {
      await this.audit.record({
        actorUserId: null,
        actorUnitId: null,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'identity',
        resourceId: null,
        outcome: 'denied',
        metadata: {providerId, issuer, reason: 'identity_unmapped'},
      });
      throw new ApiError(401, 'UNAUTHORIZED', 'אימות הזהות נכשל.');
    }

    if (!user.userActive || !user.roleActive || !user.unitActive) {
      const disabledReason = !user.userActive
        ? 'user_disabled'
        : !user.roleActive
          ? 'role_disabled'
          : 'unit_disabled';
      await this.audit.record({
        actorUserId: user.userId,
        actorUnitId: user.unitId,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'user',
        resourceId: user.userId,
        outcome: 'denied',
        metadata: {providerId, issuer, reason: disabledReason},
      });
      throw new ApiError(401, 'UNAUTHORIZED', 'אימות הזהות נכשל.');
    }

    const providerSessionHash = verification.providerSessionId?.trim()
      ? await hashOpaqueToken(`${issuer}\0${verification.providerSessionId.trim()}`)
      : null;

    // Anti-replay: a previously revoked MECHANIX session cannot be silently recreated
    // from an unchanged provider session (`sid`). A fresh provider sign-in is required.
    if (
      providerSessionHash &&
      (await this.sessions.hasRevokedProviderSession(user.userId, providerSessionHash))
    ) {
      await this.audit.record({
        actorUserId: user.userId,
        actorUnitId: user.unitId,
        requestId: input.requestId,
        action: 'auth:login',
        resourceType: 'session',
        resourceId: null,
        outcome: 'denied',
        metadata: {providerId, issuer, reason: 'provider_session_revoked'},
      });
      throw new ApiError(401, 'UNAUTHORIZED', 'המושב בוטל ונדרשת התחברות מחדש.');
    }

    const permissions = await this.sessions.getPermissionsForRoleFromDb(user.roleId);
    const now = getNow();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    const expiresAt = new Date(nowMs + this.absoluteTimeoutMs).toISOString();
    const idleExpiresAt = new Date(nowMs + this.idleTimeoutMs).toISOString();
    const maxAgeSeconds = Math.max(1, Math.floor(this.absoluteTimeoutMs / 1000));

    const sessionId = crypto.randomUUID();
    const rawSessionToken = generateOpaqueToken(32);
    const rawCsrfToken = generateOpaqueToken(32);
    const [tokenHash, csrfTokenHash, previousTokenHash] = await Promise.all([
      hashOpaqueToken(rawSessionToken),
      hashOpaqueToken(rawCsrfToken),
      input.previousRawSessionToken && input.previousRawSessionToken.length >= 16
        ? hashOpaqueToken(input.previousRawSessionToken)
        : Promise.resolve(null),
    ]);

    const {revokedSessionId} = await this.sessions.rotateSession({
      sessionId,
      userId: user.userId,
      unitId: user.unitId,
      tokenHash,
      csrfTokenHash,
      identityProviderId: providerId,
      identityIssuer: issuer,
      providerSessionHash,
      expiresAt,
      idleExpiresAt,
      nowIso,
      previousTokenHash,
    });

    if (revokedSessionId) {
      await this.audit.record({
        actorUserId: user.userId,
        actorUnitId: user.unitId,
        requestId: input.requestId,
        action: 'session:revoked',
        resourceType: 'session',
        resourceId: revokedSessionId,
        outcome: 'success',
        metadata: {reason: 'rotated'},
      });
    }

    await this.audit.record({
      actorUserId: user.userId,
      actorUnitId: user.unitId,
      requestId: input.requestId,
      action: 'session:created',
      resourceType: 'session',
      resourceId: sessionId,
      outcome: 'success',
      metadata: {providerId, issuer, rotated: Boolean(revokedSessionId)},
    });

    await this.audit.record({
      actorUserId: user.userId,
      actorUnitId: user.unitId,
      requestId: input.requestId,
      action: 'auth:login',
      resourceType: 'session',
      resourceId: sessionId,
      outcome: 'success',
      metadata: {providerId, issuer, rotated: Boolean(revokedSessionId)},
    });

    const principal: AuthenticatedPrincipal = {
      userId: user.userId,
      username: user.username,
      fullName: user.fullName,
      role: user.roleId as UserRole,
      unitId: user.unitId,
      unitName: user.unitName,
      email: user.email,
      phone: user.phone,
      sessionId,
      permissions,
    };

    return {
      principal,
      sessionId,
      rawSessionToken,
      rawCsrfToken,
      expiresAt,
      idleExpiresAt,
      rotatedFromSessionId: revokedSessionId,
      cookies: {
        sessionCookie: serializeSessionCookie(rawSessionToken, {
          name: this.sessionCookieName,
          secure: this.cookieSecure,
          maxAgeSeconds,
        }),
        csrfCookie: serializeCsrfCookie(rawCsrfToken, {
          name: this.csrfCookieName,
          secure: this.cookieSecure,
          maxAgeSeconds,
        }),
      },
    };
  }

  async logout(input: LogoutInput): Promise<LogoutResult> {
    const clearCookies = [
      serializeClearSessionCookie(this.sessionCookieName, this.cookieSecure),
      serializeClearCsrfCookie(this.csrfCookieName, this.cookieSecure),
    ];

    if (!input.rawSessionToken || input.rawSessionToken.length < 16) {
      await this.audit.record({
        actorUserId: null,
        actorUnitId: null,
        requestId: input.requestId,
        action: 'auth:logout',
        resourceType: 'session',
        resourceId: null,
        outcome: 'success',
        metadata: {revoked: false, reason: 'no_active_session'},
      });
      return {revoked: false, revokedSessionId: null, clearCookies};
    }

    const tokenHash = await hashOpaqueToken(input.rawSessionToken);
    const revoked = await this.sessions.revokeSessionByTokenHash(tokenHash, getNow().toISOString());

    await this.audit.record({
      actorUserId: revoked?.userId ?? null,
      actorUnitId: revoked?.unitId ?? null,
      requestId: input.requestId,
      action: 'auth:logout',
      resourceType: 'session',
      resourceId: revoked?.sessionId ?? null,
      outcome: 'success',
      metadata: {revoked: Boolean(revoked)},
    });

    if (revoked) {
      await this.audit.record({
        actorUserId: revoked.userId,
        actorUnitId: revoked.unitId,
        requestId: input.requestId,
        action: 'session:revoked',
        resourceType: 'session',
        resourceId: revoked.sessionId,
        outcome: 'success',
        metadata: {reason: 'logout'},
      });
    }

    return {
      revoked: Boolean(revoked),
      revokedSessionId: revoked?.sessionId ?? null,
      clearCookies,
    };
  }

  async revokeSession(input: RevokeSessionInput): Promise<{revoked: boolean}> {
    const target = await this.sessions.findSessionSummaryById(input.targetSessionId);
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'המושב המבוקש לא נמצא.');
    }

    const isOwner = target.userId === input.actor.userId;
    if (!isOwner) {
      try {
        this.assertUserManagerAccess(input.actor, target.unitId);
      } catch (err) {
        await this.audit.record({
          actorUserId: input.actor.userId,
          actorUnitId: input.actor.unitId,
          requestId: input.requestId,
          action: 'session:revoked',
          resourceType: 'session',
          resourceId: target.sessionId,
          outcome: 'denied',
          metadata: {reason: 'unauthorized_revocation'},
        });
        throw err;
      }
    }

    const revocationReason = isOwner ? 'owner_revocation' : 'admin_revocation';
    const revoked = await this.sessions.revokeSessionById(
      target.sessionId,
      getNow().toISOString(),
      revocationReason,
    );
    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'session:revoked',
      resourceType: 'session',
      resourceId: target.sessionId,
      outcome: 'success',
      metadata: {
        reason: revocationReason,
        revoked,
        targetUserId: target.userId,
      },
    });
    return {revoked};
  }

  async revokeAllUserSessions(input: RevokeAllSessionsInput): Promise<{revokedCount: number}> {
    const target = await this.sessions.findUserById(input.targetUserId);
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'המשתמש המבוקש לא נמצא.');
    }

    const isSelf = target.userId === input.actor.userId;
    if (!isSelf) {
      try {
        this.assertUserManagerAccess(input.actor, target.unitId);
      } catch (err) {
        await this.audit.record({
          actorUserId: input.actor.userId,
          actorUnitId: input.actor.unitId,
          requestId: input.requestId,
          action: 'session:revoke_all',
          resourceType: 'user',
          resourceId: target.userId,
          outcome: 'denied',
          metadata: {reason: 'unauthorized_revocation'},
        });
        throw err;
      }
    }

    const revocationReason = isSelf ? 'self_revoke_all' : 'admin_revoke_all';
    const revokedCount = await this.sessions.revokeAllUserSessions(
      target.userId,
      getNow().toISOString(),
      revocationReason,
    );
    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'session:revoke_all',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {reason: isSelf ? 'self_revoke_all' : 'admin_revoke_all', revokedCount},
    });
    return {revokedCount};
  }

  async deactivateUser(input: UserLifecycleInput): Promise<{revokedCount: number}> {
    const target = await this.sessions.findUserById(input.targetUserId);
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'המשתמש המבוקש לא נמצא.');
    }

    try {
      this.assertUserManagerAccess(input.actor, target.unitId);
    } catch (err) {
      await this.audit.record({
        actorUserId: input.actor.userId,
        actorUnitId: input.actor.unitId,
        requestId: input.requestId,
        action: 'user:deactivated',
        resourceType: 'user',
        resourceId: target.userId,
        outcome: 'denied',
        metadata: {reason: 'unauthorized_deactivation'},
      });
      throw err;
    }

    const result = await this.sessions.deactivateUserAndRevokeSessions(
      target.userId,
      getNow().toISOString(),
    );

    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'user:deactivated',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {targetUnitId: target.unitId, revokedCount: result.revokedCount},
    });
    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'session:invalidated',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {reason: 'user_deactivated', revokedCount: result.revokedCount},
    });

    return {revokedCount: result.revokedCount};
  }

  async reassignUserUnit(
    input: UserLifecycleInput & {readonly newUnitId: string},
  ): Promise<{revokedCount: number}> {
    const target = await this.sessions.findUserById(input.targetUserId);
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'המשתמש המבוקש לא נמצא.');
    }

    // Reassigning across units is strictly restricted to admin with manage_users_and_base_data.
    if (
      !input.actor.permissions.includes('manage_users_and_base_data') ||
      input.actor.role !== 'admin'
    ) {
      await this.audit.record({
        actorUserId: input.actor.userId,
        actorUnitId: input.actor.unitId,
        requestId: input.requestId,
        action: 'user:unit_reassigned',
        resourceType: 'user',
        resourceId: target.userId,
        outcome: 'denied',
        metadata: {
          reason: 'unauthorized_unit_reassignment',
          previousUnitId: target.unitId,
          newUnitId: input.newUnitId,
        },
      });
      throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה להעביר משתמש בין יחידות.');
    }

    const nextUnit = await this.sessions.findActiveUnit(input.newUnitId);
    if (!nextUnit || !nextUnit.isActive) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'יחידת היעד אינה קיימת או אינה פעילה.');
    }

    const result = await this.sessions.reassignUserUnitAndRevokeSessions(
      target.userId,
      input.newUnitId,
      getNow().toISOString(),
    );

    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'user:unit_reassigned',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {
        previousUnitId: target.unitId,
        newUnitId: input.newUnitId,
        revokedCount: result.revokedCount,
      },
    });
    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'session:invalidated',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {
        reason: 'unit_reassigned',
        previousUnitId: target.unitId,
        newUnitId: input.newUnitId,
        revokedCount: result.revokedCount,
      },
    });

    return {revokedCount: result.revokedCount};
  }

  async changeUserRole(
    input: UserLifecycleInput & {readonly newRoleId: UserRole},
  ): Promise<{revokedCount: number}> {
    const target = await this.sessions.findUserById(input.targetUserId);
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'המשתמש המבוקש לא נמצא.');
    }

    try {
      this.assertUserManagerAccess(input.actor, target.unitId);
    } catch (err) {
      await this.audit.record({
        actorUserId: input.actor.userId,
        actorUnitId: input.actor.unitId,
        requestId: input.requestId,
        action: 'user:role_changed',
        resourceType: 'user',
        resourceId: target.userId,
        outcome: 'denied',
        metadata: {
          reason: 'unauthorized_role_change',
          previousRoleId: target.roleId,
          newRoleId: input.newRoleId,
        },
      });
      throw err;
    }

    const nextRole = await this.sessions.findActiveRole(input.newRoleId);
    if (!nextRole || !nextRole.isActive) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'התפקיד המבוקש אינו קיים או אינו פעיל.');
    }

    const result = await this.sessions.changeUserRoleAndRevokeSessions(
      target.userId,
      input.newRoleId,
      getNow().toISOString(),
    );

    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'user:role_changed',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {
        previousRoleId: target.roleId,
        newRoleId: input.newRoleId,
        revokedCount: result.revokedCount,
      },
    });
    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'session:invalidated',
      resourceType: 'user',
      resourceId: target.userId,
      outcome: 'success',
      metadata: {
        reason: 'role_changed',
        previousRoleId: target.roleId,
        newRoleId: input.newRoleId,
        revokedCount: result.revokedCount,
      },
    });

    return {revokedCount: result.revokedCount};
  }

  /**
   * Explicitly maps an external provider identity (providerId, issuer, subject) to an
   * existing MECHANIX user. Strictly restricted to active admins.
   * Never auto-links by email and rejects cross-provider collisions cleanly (409 CONFLICT).
   */
  async mapUserIdentity(input: {
    readonly requestId: string;
    readonly actor: AuthenticatedPrincipal;
    readonly targetUserId: string;
    readonly providerId: string;
    readonly issuer: string;
    readonly subject: string;
  }): Promise<{identityId: string}> {
    if (
      !input.actor.permissions.includes('manage_users_and_base_data') ||
      input.actor.role !== 'admin'
    ) {
      await this.audit.record({
        actorUserId: input.actor.userId,
        actorUnitId: input.actor.unitId,
        requestId: input.requestId,
        action: 'identity:mapped',
        resourceType: 'user',
        resourceId: input.targetUserId,
        outcome: 'denied',
        metadata: {reason: 'unauthorized_identity_mapping'},
      });
      throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה לקשר זהות חיצונית למשתמש.');
    }

    const providerId = input.providerId.trim();
    const issuer = normalizeIssuer(input.issuer);
    const subject = input.subject.trim();
    if (!providerId || !issuer || !subject) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'נדרשים providerId, issuer ו-subject תקינים.');
    }

    const target = await this.sessions.findUserById(input.targetUserId);
    if (!target || !target.userActive) {
      throw new ApiError(404, 'NOT_FOUND', 'המשתמש המבוקש אינו קיים או שאינו פעיל.');
    }

    const existing = await this.sessions.findIdentityMappingByIssuerSubject(issuer, subject);
    if (existing) {
      await this.audit.record({
        actorUserId: input.actor.userId,
        actorUnitId: input.actor.unitId,
        requestId: input.requestId,
        action: 'identity:mapped',
        resourceType: 'identity',
        resourceId: existing.identityId,
        outcome: 'denied',
        metadata: {reason: 'identity_conflict', providerId, issuer},
      });
      throw new ApiError(409, 'CONFLICT', 'הזהות החיצונית כבר מקושרת למשתמש אחר.');
    }

    const identityId = crypto.randomUUID();
    await this.sessions.mapUserIdentity({
      identityId,
      userId: target.userId,
      providerId,
      issuer,
      subject,
      mappedByUserId: input.actor.userId,
      nowIso: getNow().toISOString(),
    });

    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'identity:mapped',
      resourceType: 'identity',
      resourceId: identityId,
      outcome: 'success',
      metadata: {targetUserId: target.userId, providerId, issuer},
    });

    return {identityId};
  }

  /**
   * Deactivates an external identity mapping and atomically revokes active MECHANIX sessions
   * created via that provider and issuer. Preserves historical mappings and audit logs.
   */
  async revokeUserIdentity(input: {
    readonly requestId: string;
    readonly actor: AuthenticatedPrincipal;
    readonly identityId: string;
  }): Promise<{revokedCount: number}> {
    const mapping = await this.sessions.findIdentityMappingById(input.identityId);
    if (!mapping) {
      throw new ApiError(404, 'NOT_FOUND', 'מיפוי הזהות המבוקש לא נמצא.');
    }

    if (
      !input.actor.permissions.includes('manage_users_and_base_data') ||
      input.actor.role !== 'admin'
    ) {
      await this.audit.record({
        actorUserId: input.actor.userId,
        actorUnitId: input.actor.unitId,
        requestId: input.requestId,
        action: 'identity:revoked',
        resourceType: 'identity',
        resourceId: mapping.identityId,
        outcome: 'denied',
        metadata: {reason: 'unauthorized_identity_revocation'},
      });
      throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה לבטל קישור זהות חיצונית.');
    }

    const result = await this.sessions.revokeUserIdentityAndSessions({
      identityId: mapping.identityId,
      userId: mapping.userId,
      providerId: mapping.providerId,
      issuer: mapping.issuer,
      nowIso: getNow().toISOString(),
      reason: 'identity_unmapped',
    });

    await this.audit.record({
      actorUserId: input.actor.userId,
      actorUnitId: input.actor.unitId,
      requestId: input.requestId,
      action: 'identity:revoked',
      resourceType: 'identity',
      resourceId: mapping.identityId,
      outcome: 'success',
      metadata: {
        targetUserId: mapping.userId,
        providerId: mapping.providerId,
        issuer: mapping.issuer,
        revokedCount: result.revokedCount,
      },
    });

    return {revokedCount: result.revokedCount};
  }

  /**
   * Synchronizes a provider-side session revocation event (e.g., Clerk `session.revoked` /
   * `session.ended` webhook) into MECHANIX D1 sessions.
   */
  async syncProviderSessionRevoked(input: {
    readonly requestId: string;
    readonly providerId: string;
    readonly issuer: string;
    readonly providerSessionId: string;
  }): Promise<{revokedCount: number}> {
    const issuer = normalizeIssuer(input.issuer);
    const providerSessionId = input.providerSessionId.trim();
    if (!issuer || !providerSessionId) {
      return {revokedCount: 0};
    }

    const providerSessionHash = await hashOpaqueToken(`${issuer}\0${providerSessionId}`);
    const revoked = await this.sessions.revokeSessionsByProviderSessionHash(
      providerSessionHash,
      getNow().toISOString(),
      'provider_revoked',
    );

    for (const row of revoked) {
      await this.audit.record({
        actorUserId: row.userId,
        actorUnitId: row.unitId,
        requestId: input.requestId,
        action: 'session:revoked',
        resourceType: 'session',
        resourceId: row.sessionId,
        outcome: 'success',
        metadata: {reason: 'provider_revoked', providerId: input.providerId, issuer},
      });
    }

    return {revokedCount: revoked.length};
  }

  /**
   * Synchronizes a provider-side user disable/ban/delete event (e.g., Clerk `user.deleted` /
   * `user.banned` / `user.locked`) by revoking all active sessions for the mapped user.
   * Does not delete MECHANIX users, equipment, or historical audit records.
   */
  async syncProviderUserDisabled(input: {
    readonly requestId: string;
    readonly providerId: string;
    readonly issuer: string;
    readonly subject: string;
  }): Promise<{revokedCount: number}> {
    const mapped = await this.sessions.findUserByIdentity({
      providerId: input.providerId,
      issuer: input.issuer,
      subject: input.subject,
    });
    if (!mapped) {
      return {revokedCount: 0};
    }

    const result = await this.sessions.deactivateUserAndRevokeSessions(
      mapped.userId,
      getNow().toISOString(),
    );

    await this.audit.record({
      actorUserId: null,
      actorUnitId: mapped.unitId,
      requestId: input.requestId,
      action: 'user:deactivated',
      resourceType: 'user',
      resourceId: mapped.userId,
      outcome: 'success',
      metadata: {
        reason: 'provider_user_disabled',
        providerId: input.providerId,
        issuer: normalizeIssuer(input.issuer),
        revokedCount: result.revokedCount,
      },
    });

    return {revokedCount: result.revokedCount};
  }
}
