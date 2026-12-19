import type { NextFunction, Request, Response } from 'express';

const { extractBearerToken, verifyAccessToken } = require('../../backend/src/api/v1/auth/jwt-verify');
const { getJwtSecret } = require('@rsv360/shared');
/** Keep module ref (not destructured) so tests can spy enforceDpopIfEnabled without double-bind. */
const dpopService = require('../../backend/src/api/v1/auth/dpop.service');
const { normalizeEnterpriseClaim } = require('../modules/multi-property/context/enterprise-claim');

/**
 * WS-04 / S6 (R8): `req.user.enterpriseId` = CLAIM DECLARADO, nao autoridade.
 * Normaliza via `normalizeEnterpriseClaim` (string bem-formada => como esta;
 * numero legado > 0 => `ent_<n>`; resto => `undefined`, nunca fallback).
 * Autoridade final: `req.authorizedEnterpriseContext` (resolver S4, R9).
 * JWT = identidade + intencao declarada (R7); JWT != prova de membership (I-04).
 */
function declaredEnterpriseId(payload: { enterpriseId?: unknown }): string | undefined {
  const declared = normalizeEnterpriseClaim(payload?.enterpriseId);
  return declared ? declared.key : undefined;
}

type AuthenticatedUser = {
  id: number;
  email?: string;
  name?: string;
  role?: string;
  enterpriseId?: string;
};

/**
 * Aditivo A1 — per-request auth cache (not a JWT cache).
 * Ensures optionalJwt + authenticateJwt do not double-run DPoP on the same Request.
 * Never treats a pre-filled req.user as proof of authentication.
 */
const requestAuthCache = new WeakMap<object, AuthenticatedUser>();

function restoreUser(req: Request, user: AuthenticatedUser): void {
  req.user = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    enterpriseId: user.enterpriseId,
  };
}

type ResolveOk = { ok: true; cached: boolean };
type ResolveFail = { ok: false; status: number; error: string };

async function resolveAccessToken(
  req: Request,
  options: { required: boolean },
): Promise<ResolveOk | ResolveFail> {
  const cached = requestAuthCache.get(req);
  if (cached) {
    restoreUser(req, cached);
    return { ok: true, cached: true };
  }

  const token = extractBearerToken(req);
  if (!token) {
    if (options.required) {
      return { ok: false, status: 401, error: 'Token ausente' };
    }
    return { ok: true, cached: false };
  }

  // Guest portal tokens use Bearer portal_<opaque>. They are not staff JWTs.
  // optionalJwt must ignore them so portalAuthMiddleware can validate the opaque token.
  // authenticateJwt (required) still rejects them: staff routes never accept portal tokens.
  if (token.startsWith('portal_')) {
    if (options.required) {
      return { ok: false, status: 401, error: 'Token inválido ou expirado' };
    }
    return { ok: true, cached: false };
  }

  const payload = verifyAccessToken(token, getJwtSecret());
  if (!payload || payload.userId == null) {
    return { ok: false, status: 401, error: 'Token inválido ou expirado' };
  }

  const dpop = await dpopService.enforceDpopIfEnabled(req, token, payload);
  if (!dpop.ok) {
    return { ok: false, status: 401, error: 'DPoP inválido ou ausente' };
  }

  const id = Number(payload.userId);
  if (!Number.isFinite(id)) {
    return { ok: false, status: 401, error: 'Token inválido ou expirado' };
  }

  const user: AuthenticatedUser = {
    id,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    enterpriseId: declaredEnterpriseId(payload),
  };
  requestAuthCache.set(req, user);
  restoreUser(req, user);
  return { ok: true, cached: false };
}

/** Valida Bearer JWT (API v1) e popula req.user. PR-10c-a1: DPoP when flag ON + cnf.jkt. */
export async function authenticateJwt(req: Request, res: Response, next: NextFunction) {
  const result = await resolveAccessToken(req, { required: true });
  if (!result.ok) {
    return res.status(result.status).json({ success: false, error: result.error });
  }
  return next();
}

/** Autenticação opcional — não falha se token ausente. */
export async function optionalJwt(req: Request, res: Response, next: NextFunction) {
  const result = await resolveAccessToken(req, { required: false });
  if (!result.ok) {
    return res.status(result.status).json({ success: false, error: result.error });
  }
  return next();
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const role = req.user?.role;
    if (!role || !roles.includes(role)) {
      return res.status(403).json({ success: false, error: 'Acesso negado' });
    }
    return next();
  };
}

export const staffAuth = [authenticateJwt, requireRole('admin', 'manager', 'user')];

module.exports = { authenticateJwt, optionalJwt, requireRole, staffAuth };
