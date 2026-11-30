import type { Express } from 'express';
import affiliatesRouter from './routes/index';

export function registerAffiliatesModule(app: Express) {
  app.use('/api/v1/affiliates', affiliatesRouter);
  console.log('[MODULE] Affiliates (/api/v1/affiliates) registrado ✓');
}

export default affiliatesRouter;
export { affiliatesRouter };
