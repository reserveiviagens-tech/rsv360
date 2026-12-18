import { Router } from 'express';
import { authenticateJwt, requireRole } from '../../../middleware/auth.middleware';
import { requireRevenueManager } from '../../membership/revenue.guard';
import pricingRulesRoutes from './pricing-rules.routes';
import rateCalendarRoutes from './rate-calendar.routes';
import forecastRoutes from './forecast.routes';
import competitorRoutes from './competitor.routes';
import kpisRoutes from './kpis.routes';
import engineRoutes from './engine.routes';

const router = Router();

/** Explicit public: module health probe. */
router.get('/health', (_req, res) => {
  res.json({
    module: 'revenue',
    status: 'ok',
    timestamp: new Date().toISOString(),
    routes: {
      rules: '/api/revenue/rules',
      calendar: '/api/revenue/calendar',
      forecast: '/api/revenue/forecast',
      competitors: '/api/revenue/competitors',
      kpis: '/api/revenue/kpis',
      engine: '/api/revenue/engine',
    },
  });
});

/** Fail-closed: staff JWT required for pricing / calendar mutations. */
router.use(authenticateJwt);
router.use(requireRole('admin', 'manager'));
// WS-15 G-B.4: camada canonica COMPLEMENTAR atras da flag WS15_MEMBERSHIP_AUTHORITY.
// Flag OFF => no-op (legacy governa); flag ON => exige membership verificada + role >= manager.
// SOMENTE autorização — nenhuma lógica de pricing/calendar/forecast alterada.
router.use(requireRevenueManager);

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

router.use('/rules', pricingRulesRoutes);
router.use('/calendar', rateCalendarRoutes);
router.use('/forecast', forecastRoutes);
router.use('/competitors', competitorRoutes);
router.use('/kpis', kpisRoutes);
router.use('/engine', engineRoutes);

export default router;

export { default as pricingRulesRoutes } from './pricing-rules.routes';
export { default as rateCalendarRoutes } from './rate-calendar.routes';
export { default as forecastRoutes } from './forecast.routes';
export { default as competitorRoutes } from './competitor.routes';
export { default as kpisRoutes } from './kpis.routes';
export { default as engineRoutes } from './engine.routes';

module.exports = router;
