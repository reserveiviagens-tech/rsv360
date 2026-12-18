import { Router } from 'express';
import { authenticateJwt } from '../../../middleware/auth.middleware';
import roomsRoutes from './room-status.routes';
import tasksRoutes from './tasks.routes';
import maintenanceRoutes from './maintenance.routes';
import checklistsRoutes from './checklists.routes';
import schedulerRoutes from './scheduler.routes';

const router = Router();

/** Explicit public: module health probe. */
router.get('/health', (_req, res) => {
  res.json({
    module: 'housekeeping',
    status: 'ok',
    timestamp: new Date().toISOString(),
    routes: {
      rooms: '/api/housekeeping/rooms',
      tasks: '/api/housekeeping/tasks',
      maintenance: '/api/housekeeping/maintenance',
      checklists: '/api/housekeeping/checklists',
      schedulerStatus: '/api/housekeeping/scheduler/status',
      schedulerRun: '/api/housekeeping/scheduler/run',
    },
  });
});

/**
 * Fail-closed: JWT required. Role checks stay on route handlers via hk requireRole
 * (JWT claim only — x-user-role spoof ignored).
 */
router.use(authenticateJwt);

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

router.use('/rooms', roomsRoutes);
router.use('/tasks', tasksRoutes);
router.use('/maintenance', maintenanceRoutes);
router.use('/checklists', checklistsRoutes);
router.use('/scheduler', schedulerRoutes);

export default router;

export { default as roomsRoutes } from './room-status.routes';
export { default as tasksRoutes } from './tasks.routes';
export { default as maintenanceRoutes } from './maintenance.routes';
export { default as checklistsRoutes } from './checklists.routes';
export { default as schedulerRoutes } from './scheduler.routes';

module.exports = router;

