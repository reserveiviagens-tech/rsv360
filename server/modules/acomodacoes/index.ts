import type { Express } from 'express';
import acomodacoesRouter from './routes/index';
import importRouter from './routes/import.routes';
import syncRouter from './routes/sync.routes';
import anfitriaoRouter from './routes/anfitriao.routes';
import tarifasRouter from './routes/tarifas.routes';

import hotelEngineRouter from './routes/hotel-engine.routes';

export function registerAcomodacoesModule(app: Express) {
  app.use('/api/v1/acomodacoes', acomodacoesRouter);
  app.use('/api/v1/acomodacoes/import', importRouter);
  app.use('/api/v1/acomodacoes/sync', syncRouter);
  app.use('/api/v1/acomodacoes/anfitriao', anfitriaoRouter);
  app.use('/api/v1/tarifas', tarifasRouter);
  app.use('/api/v1/hotels', hotelEngineRouter);
  console.log('[MODULE] Acomodações + Motor de Hotéis e Parceiros (Onda 5) registrado ✓');
}

export { hotelEngineRouter };

module.exports = { registerAcomodacoesModule, acomodacoesRouter };
