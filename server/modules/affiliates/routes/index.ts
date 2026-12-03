/**
 * Affiliates Routes (Issue #34)
 * Endpoints de Afiliados: Perfil, Referrals, Payouts, Commissions com fallback 404 estruturado
 * Respostas no envelope canônico { success, data, error, meta }
 */

import { Router, type Request, type Response } from 'express';
import { createApiEnvelope } from '@rsv360/shared';
import {
  affiliatesService,
  formatAffiliate,
  formatCommission,
  formatPayout,
  formatReferral,
} from '../services/affiliates.service';
import { optionalJwt } from '../../../middleware/auth.middleware';
import { publicLimiter } from '../../../middleware/public-limiter';

const router = Router();

function sendEnvelope<T>(
  res: Response,
  data: T | null,
  error: string | null = null,
  status: number = 200,
  meta?: Record<string, unknown>,
) {
  const envelope = createApiEnvelope(data, error, meta);
  return res.status(status).json(envelope);
}

async function resolveAffiliateFromRequest(
  req: Request,
  explicitId?: number,
) {
  if (typeof explicitId === 'number' && Number.isFinite(explicitId)) {
    return affiliatesService.getAffiliateById(explicitId);
  }

  const queryId = req.query.affiliateId ? Number(req.query.affiliateId) : undefined;
  if (queryId && Number.isFinite(queryId)) {
    return affiliatesService.getAffiliateById(queryId);
  }

  const userId = req.user?.id;
  if (userId) {
    const fromUser = await affiliatesService.getAffiliateByUserId(userId);
    if (fromUser) return fromUser;
  }

  return affiliatesService.getDefaultAffiliate();
}

/**
 * GET /api/v1/affiliates/me
 * Retorna o perfil do afiliado autenticado ou o padrão
 */
router.get('/me', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliate = await resolveAffiliateFromRequest(req);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404);
    }
    return sendEnvelope(res, formatAffiliate(affiliate), null, 200);
  } catch (err: unknown) {
    console.error('[affiliates] GET /me error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar perfil de afiliado', 500);
  }
});

/**
 * GET /api/v1/affiliates/referrals
 * Lista referências do afiliado da sessão/query
 */
router.get('/referrals', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliate = await resolveAffiliateFromRequest(req);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404);
    }
    const rows = await affiliatesService.listReferrals(affiliate.id);
    return sendEnvelope(res, rows.map(formatReferral), null, 200, { affiliateId: affiliate.id });
  } catch (err: unknown) {
    console.error('[affiliates] GET /referrals error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar indicações', 500);
  }
});

/**
 * GET /api/v1/affiliates/payouts
 * Lista pagamentos do afiliado da sessão/query
 */
router.get('/payouts', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliate = await resolveAffiliateFromRequest(req);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404);
    }
    const rows = await affiliatesService.listPayouts(affiliate.id);
    return sendEnvelope(res, rows.map(formatPayout), null, 200, { affiliateId: affiliate.id });
  } catch (err: unknown) {
    console.error('[affiliates] GET /payouts error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar pagamentos', 500);
  }
});

/**
 * GET /api/v1/affiliates/commissions
 * Lista comissões do afiliado da sessão/query
 */
router.get('/commissions', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliate = await resolveAffiliateFromRequest(req);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404);
    }
    const rows = await affiliatesService.listCommissions(affiliate.id);
    return sendEnvelope(res, rows.map(formatCommission), null, 200, { affiliateId: affiliate.id });
  } catch (err: unknown) {
    console.error('[affiliates] GET /commissions error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar comissões', 500);
  }
});

function parseIdParam(param: unknown): number {
  const val = Array.isArray(param) ? param[0] : param;
  return Number(val);
}

/**
 * GET /api/v1/affiliates/:id
 * Consulta dados de um afiliado específico por ID
 */
router.get('/:id', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliateId = parseIdParam(req.params.id);
    if (!Number.isFinite(affiliateId) || affiliateId <= 0) {
      return sendEnvelope(res, null, 'ID de afiliado inválido', 400);
    }

    const affiliate = await affiliatesService.getAffiliateById(affiliateId);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404, { affiliateId });
    }

    return sendEnvelope(res, formatAffiliate(affiliate), null, 200);
  } catch (err: unknown) {
    console.error('[affiliates] GET /:id error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar afiliado', 500);
  }
});

/**
 * GET /api/v1/affiliates/:id/referrals
 * Lista indicações de um afiliado específico com fallback 404
 */
router.get('/:id/referrals', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliateId = parseIdParam(req.params.id);
    if (!Number.isFinite(affiliateId) || affiliateId <= 0) {
      return sendEnvelope(res, null, 'ID de afiliado inválido', 400);
    }

    const affiliate = await affiliatesService.getAffiliateById(affiliateId);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404, { affiliateId });
    }

    const rows = await affiliatesService.listReferrals(affiliateId);
    return sendEnvelope(res, rows.map(formatReferral), null, 200, { affiliateId });
  } catch (err: unknown) {
    console.error('[affiliates] GET /:id/referrals error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar indicações', 500);
  }
});

/**
 * GET /api/v1/affiliates/:id/payouts
 * Lista pagamentos de um afiliado específico com fallback 404
 */
router.get('/:id/payouts', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliateId = parseIdParam(req.params.id);
    if (!Number.isFinite(affiliateId) || affiliateId <= 0) {
      return sendEnvelope(res, null, 'ID de afiliado inválido', 400);
    }

    const affiliate = await affiliatesService.getAffiliateById(affiliateId);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404, { affiliateId });
    }

    const rows = await affiliatesService.listPayouts(affiliateId);
    return sendEnvelope(res, rows.map(formatPayout), null, 200, { affiliateId });
  } catch (err: unknown) {
    console.error('[affiliates] GET /:id/payouts error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar pagamentos', 500);
  }
});

/**
 * GET /api/v1/affiliates/:id/commissions
 * Lista comissões de um afiliado específico com fallback 404
 */
router.get('/:id/commissions', optionalJwt, publicLimiter, async (req: Request, res: Response) => {
  try {
    const affiliateId = parseIdParam(req.params.id);
    if (!Number.isFinite(affiliateId) || affiliateId <= 0) {
      return sendEnvelope(res, null, 'ID de afiliado inválido', 400);
    }

    const affiliate = await affiliatesService.getAffiliateById(affiliateId);
    if (!affiliate) {
      return sendEnvelope(res, null, 'Afiliado não encontrado', 404, { affiliateId });
    }

    const rows = await affiliatesService.listCommissions(affiliateId);
    return sendEnvelope(res, rows.map(formatCommission), null, 200, { affiliateId });
  } catch (err: unknown) {
    console.error('[affiliates] GET /:id/commissions error:', err);
    return sendEnvelope(res, null, 'Erro interno ao consultar comissões', 500);
  }
});

export default router;
export { router as affiliatesRouter };
