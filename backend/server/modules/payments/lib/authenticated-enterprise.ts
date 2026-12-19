import type { Request, Response } from 'express';

/**
 * Staff payment tenant comes only from the authenticated JWT claim.
 * Body, query and headers may request a tenant at the middleware boundary,
 * but they are never authority for payment writes or reads.
 */
export function readAuthenticatedEnterpriseId(req: Request): string | null {
  const raw = req.user?.enterpriseId;
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  return null;
}

export function requireAuthenticatedEnterpriseId(req: Request, res: Response): string | null {
  const enterpriseId = readAuthenticatedEnterpriseId(req);
  if (!enterpriseId) {
    res.status(403).json({
      error: 'Claim enterprise ausente',
      code: 'ENTERPRISE_CLAIM_MISSING',
    });
    return null;
  }
  return enterpriseId;
}
