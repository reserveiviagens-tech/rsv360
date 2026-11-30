/**
 * Testes Unitários de Rotas: Hotel Engine API (Onda 5)
 * Validação de endpoints /api/v1/hotels com envelope canônico { success, data, error, meta }
 */

import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockListHotelsCatalog = jest.fn<any>();
const mockGetHotelDetails = jest.fn<any>();
const mockCalculateBookingQuote = jest.fn<any>();

jest.mock('../../../../server/middleware/public-limiter', () => ({
  publicLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

jest.mock('../../../../server/modules/acomodacoes/services/hotel-engine.service', () => ({
  hotelEngineService: {
    listHotelsCatalog: (...args: unknown[]) => mockListHotelsCatalog(...args),
    getHotelDetails: (...args: unknown[]) => mockGetHotelDetails(...args),
    calculateBookingQuote: (...args: unknown[]) => mockCalculateBookingQuote(...args),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const hotelEngineRouter = require('../../../../server/modules/acomodacoes/routes/hotel-engine.routes').default;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/hotels', hotelEngineRouter);
  return app;
}

describe('Hotel Engine Routes /api/v1/hotels (Onda 5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/hotels', () => {
    it('retorna catálogo paginado no envelope canônico', async () => {
      mockListHotelsCatalog.mockResolvedValueOnce({
        items: [
          {
            id: 1,
            slug: 'piazza-diroma',
            hotelId: 'piazza-diroma',
            nomeOficial: 'Piazza diRoma',
            cidade: 'Caldas Novas',
            totalAcomodacoes: 12,
            precoMinimoDiaria: 280,
            precoMaximoDiaria: 450,
            partnerSummary: {
              displayName: 'DiRoma Parceiro',
              associationRole: 'commercial_owner',
              commercialTerms: {
                rateBps: 8500,
                basis: 'booking_gross',
              },
            },
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });

      const res = await request(buildApp()).get('/api/v1/hotels?cidade=Caldas+Novas');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.error).toBeNull();
      expect(res.body.meta?.timestamp).toBeDefined();
      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.items[0].hotelId).toBe('piazza-diroma');
      expect(res.body.data.items[0].partnerSummary.displayName).toBe('DiRoma Parceiro');
    });

    it('retorna 400 se parâmetros forem inválidos', async () => {
      const res = await request(buildApp()).get('/api/v1/hotels?page=-5');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toContain('Parâmetros de busca inválidos');
      expect(res.body.meta?.timestamp).toBeDefined();
    });
  });

  describe('GET /api/v1/hotels/:identifier', () => {
    it('retorna 200 com detalhes do hotel e termos do parceiro', async () => {
      mockGetHotelDetails.mockResolvedValueOnce({
        hotel: {
          id: 5,
          hotelId: 'resort-do-lago',
          nomeOficial: 'Resort do Lago',
          cidade: 'Caldas Novas',
        },
        acomodacoes: [
          { id: 10, titulo: 'Flat 1 Quarto', precoDiaria: 220, capacidadeMax: 4 },
        ],
        partnerSummary: {
          partnerId: 'partner-uuid-999',
          displayName: 'Wam Brasil',
          associationRole: 'commercial_owner',
          commercialTerms: {
            rateBps: 8200,
            basis: 'booking_gross',
          },
        },
      });

      const res = await request(buildApp()).get('/api/v1/hotels/resort-do-lago');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.hotel.nomeOficial).toBe('Resort do Lago');
      expect(res.body.data.acomodacoes).toHaveLength(1);
      expect(res.body.data.partnerSummary.displayName).toBe('Wam Brasil');
      expect(res.body.meta?.timestamp).toBeDefined();
    });

    it('retorna 404 quando o hotel não é encontrado', async () => {
      mockGetHotelDetails.mockResolvedValueOnce(null);

      const res = await request(buildApp()).get('/api/v1/hotels/hotel-inexistente');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toBe('Hotel não encontrado');
    });
  });

  describe('POST /api/v1/hotels/quote', () => {
    it('retorna cotação com repartição do parceiro calculada no envelope canônico', async () => {
      mockCalculateBookingQuote.mockResolvedValueOnce({
        hotel: { id: 1, hotelId: 'piazza-diroma', nomeOficial: 'Piazza diRoma', cidade: 'Caldas Novas' },
        stay: { checkIn: '2026-12-20', checkOut: '2026-12-23', nights: 3, hospedes: 2 },
        pricing: { pricePerNightCents: 30000, nights: 3, grossTotalCents: 90000, currency: 'BRL' },
        partnerSplit: {
          hasCommercialPartner: true,
          partnerId: 'partner-uuid-1',
          partnerName: 'DiRoma',
          rateBps: 8000,
          partnerShareCents: 72000,
          platformShareCents: 18000,
          termsBasis: 'booking_gross',
        },
      });

      const res = await request(buildApp())
        .post('/api/v1/hotels/quote')
        .send({
          hotelIdentifier: 'piazza-diroma',
          checkIn: '2026-12-20',
          checkOut: '2026-12-23',
          hospedes: 2,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.error).toBeNull();
      expect(res.body.data.pricing.grossTotalCents).toBe(90000);
      expect(res.body.data.partnerSplit.partnerShareCents).toBe(72000);
      expect(res.body.data.partnerSplit.platformShareCents).toBe(18000);
      expect(res.body.meta?.timestamp).toBeDefined();
    });

    it('retorna 400 se data for inválida', async () => {
      const res = await request(buildApp())
        .post('/api/v1/hotels/quote')
        .send({
          hotelIdentifier: 'piazza-diroma',
          checkIn: 'data-invalida',
          checkOut: '2026-12-23',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toContain('Formato de checkIn deve ser YYYY-MM-DD');
    });
  });
});
