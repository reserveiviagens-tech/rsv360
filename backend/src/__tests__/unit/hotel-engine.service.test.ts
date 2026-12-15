/**
 * Testes Unitários: Hotel Engine Service (Onda 5)
 * Validação de catálogo de hotéis, enriquecimento de termos comerciais e cálculo de split
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { hotelEngineService } from '../../../../server/modules/acomodacoes/services/hotel-engine.service';
import { computeEarningCents } from '../../../../server/modules/partners/services/partner-commercial-terms.util';

describe('Hotel Engine Service (Onda 5)', () => {
  describe('Cálculo de diárias e repartição de receita com parceiro', () => {
    it('calcula corretamente a repartição de receita em basis points (rate_bps)', () => {
      // 3 diárias a R$ 300 = R$ 900 (90.000 centavos)
      const baseCents = 90000;
      // Taxa do parceiro comercial = 85% (8500 bps)
      const rateBps = 8500;

      const partnerShare = computeEarningCents(baseCents, rateBps);
      const platformShare = baseCents - partnerShare;

      expect(partnerShare).toBe(76500); // R$ 765,00
      expect(platformShare).toBe(13500); // R$ 135,00 (15%)
      expect(partnerShare + platformShare).toBe(baseCents);
    });

    it('rejeita baseCents negativa ou rateBps fora do intervalo [0, 10000]', () => {
      expect(() => computeEarningCents(-100, 1000)).toThrow('baseCents must be a non-negative integer');
      expect(() => computeEarningCents(10000, 10001)).toThrow('rateBps must be an integer in [0, 10000]');
      expect(() => computeEarningCents(10000, -1)).toThrow('rateBps must be an integer in [0, 10000]');
    });

    it('calcula cotação com hotel e termos mockados', async () => {
      const mockGetHotelDetails = jest.spyOn(hotelEngineService, 'getHotelDetails').mockResolvedValueOnce({
        hotel: {
          id: 1,
          slug: 'lacqua-diroma',
          hotelId: 'lacqua-diroma',
          nomeOficial: "L'Acqua diRoma",
          nomeNormalizado: 'lacqua diroma',
          tipo: 'condominio',
          cidade: 'Caldas Novas',
          status: 'aprovado',
          criadoPor: 1,
          websiteContentId: 'wc-1',
          metadata: { stars: 4 },
          ativo: true,
          tarifarioDinamicoAtivo: true,
          criadoEm: new Date(),
          atualizadoEm: new Date(),
        },
        acomodacoes: [
          {
            id: 101,
            titulo: 'Suíte Luxo Termal',
            precoDiaria: 350,
            capacidadeMax: 4,
            quartos: 1,
          },
        ],
        partnerSummary: {
          partnerId: '00000000-0000-0000-0000-000000000001',
          displayName: 'DiRoma Empreendimentos',
          code: 'DIROMA_PARTNER',
          associationId: '11111111-1111-1111-1111-111111111111',
          associationRole: 'commercial_owner',
          associationStatus: 'active',
          commercialTerms: {
            id: '22222222-2222-2222-2222-222222222222',
            rateKind: 'percent_bps',
            rateBps: 8000, // 80% parceiro / 20% plataforma
            fixedAmountCents: null,
            basis: 'booking_gross',
            status: 'active',
            version: 1,
          },
        },
      });

      // ISO com offset fixo — evita que 'YYYY-MM-DD' (UTC) vire mês 11 no fuso BRT e 12 no CI.
      const quote = await hotelEngineService.calculateBookingQuote({
        hotelIdentifier: 'lacqua-diroma',
        acomodacaoId: 101,
        checkIn: '2026-12-01T12:00:00-03:00',
        checkOut: '2026-12-04T12:00:00-03:00', // 3 noites
        hospedes: 2,
      });

      expect(mockGetHotelDetails).toHaveBeenCalledWith('lacqua-diroma', expect.any(Date));
      expect(quote.hotel.hotelId).toBe('lacqua-diroma');
      expect(quote.acomodacao?.id).toBe(101);
      expect(quote.stay.nights).toBe(3);
      // Dez/2026 = alta temporada (×1.30): 3 × R$ 350 × 1.30 = R$ 1.365,00
      expect(quote.pricing.grossTotalCents).toBe(136500);
      expect(quote.pricing.seasonalMultiplier).toBe(1.30);
      expect(quote.partnerSplit.hasCommercialPartner).toBe(true);
      expect(quote.partnerSplit.partnerId).toBe('00000000-0000-0000-0000-000000000001');
      expect(quote.partnerSplit.partnerShareCents).toBe(109200); // 80% de 1365.00
      expect(quote.partnerSplit.platformShareCents).toBe(27300); // 20% de 1365.00
      expect(quote.partnerSplit.snapshotPolicy?.termsId).toBe('22222222-2222-2222-2222-222222222222');
    });

    it('calcula cotação com hotel sem parceiro comercial (100% plataforma)', async () => {
      jest.spyOn(hotelEngineService, 'getHotelDetails').mockResolvedValueOnce({
        hotel: {
          id: 2,
          slug: 'hotel-independente',
          hotelId: 'hotel-independente',
          nomeOficial: 'Pousada Independente',
          nomeNormalizado: 'pousada independente',
          tipo: 'pousada',
          cidade: 'Caldas Novas',
          status: 'aprovado',
          criadoPor: 1,
          websiteContentId: null,
          metadata: {},
          ativo: true,
          tarifarioDinamicoAtivo: false,
          criadoEm: new Date(),
          atualizadoEm: new Date(),
        },
        acomodacoes: [
          {
            id: 202,
            titulo: 'Quarto Padrão',
            precoDiaria: 200,
            capacidadeMax: 2,
            quartos: 1,
          },
        ],
        partnerSummary: null,
      });

      const quote = await hotelEngineService.calculateBookingQuote({
        hotelIdentifier: 'hotel-independente',
        checkIn: '2026-12-10',
        checkOut: '2026-12-12', // 2 noites
      });

      expect(quote.stay.nights).toBe(2);
      // Dezembro possui multiplicador sazonal de alta temporada (1.30x): 2 * 200 * 1.30 = 520.00 (52000 centavos)
      expect(quote.pricing.grossTotalCents).toBe(52000);
      expect(quote.pricing.seasonalMultiplier).toBe(1.30);
      expect(quote.pricing.seasonName).toBe('alta_temporada');
      expect(quote.partnerSplit.hasCommercialPartner).toBe(false);
      expect(quote.partnerSplit.partnerShareCents).toBe(0);
      expect(quote.partnerSplit.platformShareCents).toBe(52000);
    });
  });

  describe('Onda 6: Busca Geoespacial (Haversine) e Sazonalidade', () => {
    it('calcula distancia Haversine com precisao entre dois pontos conhecidos', async () => {
      const { calculateHaversineDistanceKm } = await import('../../../../server/modules/acomodacoes/services/hotel-engine.service');
      // Coordenadas: Praca Primavera Caldas Novas (-17.7444, -48.6258) e Hot Park Rio Quente (-17.7778, -48.7611)
      const distance = calculateHaversineDistanceKm(-17.7444, -48.6258, -17.7778, -48.7611);
      expect(distance).toBeGreaterThan(14.0);
      expect(distance).toBeLessThan(15.5);
    });

    it('aplica multiplicadores de sazonalidade corretos conforme o mes', async () => {
      const { getSeasonalMultiplier } = await import('../../../../server/modules/acomodacoes/services/hotel-engine.service');
      
      const altaDezembro = getSeasonalMultiplier(new Date(Date.UTC(2026, 11, 15)));
      expect(altaDezembro.multiplier).toBe(1.30);
      expect(altaDezembro.seasonName).toBe('alta_temporada');

      const mediaOutubro = getSeasonalMultiplier(new Date(Date.UTC(2026, 9, 10)));
      expect(mediaOutubro.multiplier).toBe(1.15);
      expect(mediaOutubro.seasonName).toBe('media_temporada');

      const baixaNovembro = getSeasonalMultiplier(new Date(Date.UTC(2026, 10, 20)));
      expect(baixaNovembro.multiplier).toBe(1.0);
      expect(baixaNovembro.seasonName).toBe('baixa_temporada');
    });
  });

});
