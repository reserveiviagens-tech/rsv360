const { verifyAccessToken, verifyMfaEnrollmentToken } = require('./jwt-verify');

function normalizeSessionPayload(payload) {
  const userId = payload.userId ?? payload.sub ?? payload.id;
  if (!userId) return null;

  const role = payload.role ?? 'user';
  const enterpriseId = payload.enterpriseId ?? payload.enterprise_id ?? 'ent_1';

  return {
    authenticated: true,
    user: {
      id: String(userId),
      email: payload.email ?? '',
      name: payload.name ?? payload.email ?? 'Usuário',
      enterpriseId: String(enterpriseId),
      roles: Array.isArray(payload.roles) ? payload.roles : [role],
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
    },
    session: {
      enterpriseId: String(enterpriseId),
      userId: String(userId),
      roles: Array.isArray(payload.roles) ? payload.roles : [role],
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
    },
  };
}

/**
 * Resolves GET /session from a verified bearer credential only (no rate limit).
 * @returns {{ status: number, body: Record<string, unknown> }}
 */
function buildSessionResponseFromBearer(token, secret) {
  if (!token) {
    return { status: 401, body: { authenticated: false, error: 'Token ausente' } };
  }
  if (!secret || typeof secret !== 'string') {
    return { status: 503, body: { authenticated: false, error: 'Serviço temporariamente indisponível' } };
  }

  if (verifyMfaEnrollmentToken(token, secret)) {
    return {
      status: 403,
      body: {
        authenticated: false,
        requires_mfa_enrollment: true,
        error: 'Conclua o cadastro MFA antes de acessar outras páginas',
      },
    };
  }

  const accessPayload = verifyAccessToken(token, secret);
  if (accessPayload === null) {
    return { status: 401, body: { authenticated: false, error: 'Token inválido ou expirado' } };
  }

  const body = normalizeSessionPayload(accessPayload);
  if (body === null) {
    return { status: 401, body: { authenticated: false, error: 'Payload inválido' } };
  }
  body.user.token = token;
  return { status: 200, body };
}

module.exports = {
  buildSessionResponseFromBearer,
  normalizeSessionPayload,
};