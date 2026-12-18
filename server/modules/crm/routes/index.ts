import { Router } from 'express';
import { authenticateJwt, requireRole } from '../../../middleware/auth.middleware';
import { requireCrmManager } from '../../membership/crm.guard';
import guestsRoutes from './guest-profiles.routes';
import loyaltyRoutes from './loyalty.routes';
import campaignsRoutes from './campaigns.routes';
import segmentsRoutes from './segments.routes';
import kpisRoutes from './kpis.routes';

const router = Router();

/** Explicit public: module health probe. */
router.get('/health', (_req, res) => {
  res.json({
    module: 'crm',
    status: 'ok',
    timestamp: new Date().toISOString(),
    /** Aruanda B6 — documented exception: CRM is not under /api/v1. */
    apiPrefix: '/api/crm',
    underApiV1: false,
    routes: {
      guests: '/api/crm/guests',
      loyalty: '/api/crm/loyalty',
      campaigns: '/api/crm/campaigns',
      segments: '/api/crm/segments',
      kpis: '/api/crm/kpis',
    },
  });
});

/** Fail-closed: staff JWT required for all CRM data routes. */
router.use(authenticateJwt);
router.use(requireRole('admin', 'manager'));
// WS-15 G-B.1: camada canonica COMPLEMENTAR atras da flag WS15_MEMBERSHIP_AUTHORITY.
// Flag OFF => no-op (legacy governa); flag ON => exige membership verificada + role >= manager.
router.use(requireCrmManager);

/**
 * C1 — tenant scope is mandatory. Express 5 exposes req.query as a getter, so
 * mutating query.property_id is discarded. Listing routes must read req.propertyId.
 * Body property_id is overwritten so clients cannot write another tenant.
 */
router.use((req, res, next) => {
  const propertyId = Number((req as { propertyId?: unknown }).propertyId);
  if (!Number.isInteger(propertyId) || propertyId <= 0) {
    return res.status(403).json({
      success: false,
      error: 'Nenhuma propriedade no contexto',
      code: 'PROPERTY_CONTEXT_REQUIRED',
    });
  }
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    (req.body as { property_id?: number }).property_id = propertyId;
  }
  return next();
});

router.use('/guests', guestsRoutes);
router.use('/loyalty', loyaltyRoutes);
router.use('/campaigns', campaignsRoutes);
router.use('/segments', segmentsRoutes);
router.use('/kpis', kpisRoutes);

export function registerCrmRoutes(app: any) {
  // Canonical prefix — keep in sync with registerCrmModule (/api/crm, not /api/v1/crm).
  app.use('/api/crm', router);
}

export default router;

module.exports = router;
