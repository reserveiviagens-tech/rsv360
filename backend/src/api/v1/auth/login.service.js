const { getJwtSecret } = require('@rsv360/shared');
const bcrypt = require('bcryptjs');
const { signJwt } = require('./jwt-verify');
const { signAccessTokenBound } = require('./dpop.service');
const { isDbRefreshEnabled } = require('./refresh-token.service');

function db() {
  return require('./refresh-token.service');
}

async function comparePassword(password, passwordHash) {
  if (!passwordHash) return false;
  if (passwordHash.startsWith('$2')) {
    return bcrypt.compare(password, passwordHash);
  }
  return false;
}

function getStoredPasswordHash(user) {
  return user.password_hash ?? user.password ?? null;
}

function isUserActive(user) {
  if (user.status != null) {
    return user.status === 'active';
  }
  if (user.is_active != null) {
    return user.is_active === true;
  }
  return true;
}

async function touchLastLogin(userId) {
  try {
    await db().queryDatabase('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [
      userId,
    ]);
  } catch {
    // Coluna last_login ausente em schemas legados — ignorar
  }
}

async function loginWithDatabase(email, password, meta = {}) {
  if (!isDbRefreshEnabled()) return null;

  const {
    isMfaEnforceEnabled,
    roleRequiresMfa,
    isEnrollmentWindowOpen,
  } = require('./mfa-policy');

  const users = await db().queryDatabase('SELECT * FROM users WHERE email = $1', [
    email.toLowerCase(),
  ]);

  if (!users || users.length === 0) {
    return { error: 'invalid_credentials', status: 401 };
  }

  const user = users[0];

  if (!isUserActive(user)) {
    return { error: 'account_disabled', status: 403 };
  }

  const storedHash = getStoredPasswordHash(user);

  // Accounts without a password must set one through the verified password recovery flow.
  if (!storedHash) {
    return { error: 'invalid_credentials', status: 401 };
  }
  const valid = await module.exports.comparePassword(password, storedHash);
  if (!valid) {
    return { error: 'invalid_credentials', status: 401 };
  }

  const twoFactor = require('./two-factor.service');
  const mfaOn = await twoFactor.isTwoFactorEnabled(user.id);
  const privileged = roleRequiresMfa(user.role);

  if (isMfaEnforceEnabled() && privileged) {
    if (!mfaOn) {
      if (isEnrollmentWindowOpen()) {
        const enrollmentToken = signJwt(
          {
            userId: user.id,
            email: user.email,
            role: user.role,
            purpose: 'mfa_enrollment',
            jti: require('crypto').randomUUID(),
          },
          getJwtSecret(),
          3600
        );
        const claims = JSON.parse(Buffer.from(enrollmentToken.split('.')[1], 'base64url').toString('utf8'));
        const registered = await twoFactor.registerEnrollmentToken(
          user.id,
          enrollmentToken,
          claims.exp,
          user,
          {
            completionMode:
              meta.enrollmentCompletion === 'backup_codes_only'
                ? 'backup_codes_only'
                : 'promote_session',
          }
        );
        if (!registered) {
          return { error: 'mfa_required', status: 403, message: 'Faça login novamente.' };
        }
        return {
          requires_mfa_enrollment: true,
          enrollment_token: enrollmentToken,
          expires_in: 3600,
          user: {
            id: user.id,
            email: user.email,
            role: user.role,
          },
        };
      }
      return {
        error: 'mfa_required',
        status: 403,
        message: 'MFA TOTP obrigatório para este perfil',
      };
    }
  }

  if (mfaOn) {
    const {
      isStepUpEnabled,
      loadActiveFingerprints,
      isKnownClient,
      stepUpReasons,
      logStepUp,
    } = require('./step-up.service');

    if (isStepUpEnabled()) {
      const fingerprints = await loadActiveFingerprints(user.id);
      if (isKnownClient(meta.ipAddress, meta.userAgent, fingerprints)) {
        // Known device: skip TOTP challenge when step-up mode is on
        return issueLoginTokens(user, meta);
      }
      logStepUp(user.id, stepUpReasons(meta.ipAddress, meta.userAgent, fingerprints));
      const challenge = await twoFactor.createLoginChallenge(user.id);
      return {
        requires_2fa: true,
        temp_token: challenge.temp_token,
        expires_in: challenge.expires_in,
      };
    }

    const challenge = await twoFactor.createLoginChallenge(user.id);
    return {
      requires_2fa: true,
      temp_token: challenge.temp_token,
      expires_in: challenge.expires_in,
    };
  }

  if (require('./step-up.service').isStepUpEnabled()) {
    const {
      loadActiveFingerprints,
      isKnownClient,
      logStepUpSkip,
    } = require('./step-up.service');
    const fingerprints = await loadActiveFingerprints(user.id);
    if (!isKnownClient(meta.ipAddress, meta.userAgent, fingerprints)) {
      logStepUpSkip(user.id, 'no_mfa');
    }
  }

  return issueLoginTokens(user, meta);
}

async function issueLoginTokens(user, meta = {}) {
  const { resolveLoginEnterpriseClaim } = require('../tenancy/enterprise-membership.service');
  const tenant = await resolveLoginEnterpriseClaim(user.id);
  if (!tenant.ok) {
    return {
      error: tenant.code,
      status: tenant.status,
    };
  }

  await touchLastLogin(user.id);

  const accessSecret = getJwtSecret();
  const tokenClaims = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  if (tenant.enterpriseId) {
    tokenClaims.enterpriseId = tenant.enterpriseId;
    tokenClaims.enterpriseRole = tenant.enterpriseRole;
  }

  const accessToken = await signAccessTokenBound(
    tokenClaims,
    accessSecret,
    900,
    meta.req,
  );

  // PR-10c-b — bind refresh family to DPoP jkt from access cnf (single proof consumed above).
  let dpopJkt = null;
  try {
    const { verifyAccessToken } = require('./jwt-verify');
    const accessPayload = verifyAccessToken(accessToken, accessSecret);
    if (typeof accessPayload?.cnf?.jkt === 'string') {
      dpopJkt = accessPayload.cnf.jkt;
    }
  } catch {
    dpopJkt = null;
  }

  const refreshSvc = db();
  const { refreshToken } = await refreshSvc.createRefreshToken(
    user.id,
    meta.deviceInfo,
    meta.ipAddress,
    meta.userAgent,
    { dpopJkt },
  );

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      ...(tenant.enterpriseId
        ? { enterpriseId: tenant.enterpriseId, enterpriseRole: tenant.enterpriseRole }
        : {}),
    },
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: 900,
  };
}

module.exports = {
  loginWithDatabase,
  isDbLoginEnabled: isDbRefreshEnabled,
  issueLoginTokens,
  comparePassword,
  getStoredPasswordHash,
};
