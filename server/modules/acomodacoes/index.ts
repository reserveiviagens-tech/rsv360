import type { Express } from 'express';
import acomodacoesRouter from './routes/index';
import syncRouter from './routes/sync.routes';
import anfitriaoRouter from './routes/anfitriao.routes';
import tarifasRouter from './routes/tarifas.routes';

import hotelEngineRouter from './routes/hotel-engine.routes';

export function registerAcomodacoesModule(app: Express) {
  app.use('/api/v1/acomodacoes', acomodacoesRouter);
  try {
    const importRoutes = require('./routes/import.routes').default || require('./routes/import.routes');
    app.use('/api/v1/acomodacoes/import', importRoutes);
  } catch (err: any) {
    console.warn('[MODULE] Acomodações Importação (xlsx) em standby:', err?.message);
  }
  app.use('/api/v1/acomodacoes/sync', syncRouter);
  app.use('/api/v1/acomodacoes/anfitriao', anfitriaoRouter);
  app.use('/api/v1/tarifas', tarifasRouter);
  app.use('/api/v1/hotels', hotelEngineRouter);
  console.log('[MODULE] Acomodações + Motor de Hotéis e Parceiros (Onda 5) registrado ✓');
}

export { hotelEngineRouter };

module.exports = { registerAcomodacoesModule, acomodacoesRouter };
