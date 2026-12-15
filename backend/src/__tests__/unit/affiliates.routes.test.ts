/**
 * Testes Unitários de Rotas: Affiliates API (Issue #34)
 * Validação de endpoints /api/v1/affiliates com envelope canônico { success, data, error, meta }
 * e fallback 404 estruturado para IDs inexistentes
 */

import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockGetAffiliateById = jest.fn<any>();
const mockGetAffiliateByUserId = jest.fn<any>();
const mockGetDefaultAffiliate = jest.fn<any>();
const mockListReferrals = jest.fn<any>();
const mockListPayouts = jest.fn<any>();
const mockListCommissions = jest.fn<any>();

jest.mock('../../../../server/middleware/public-limiter', () => ({
  publicLimiter: (_req: any, _res: any, next: any) => next(),
}));

jest.mock('../../../../server/middleware/auth.middleware', () => ({
  optionalJwt: (_req: any, _res: any, next: any) => next(),
}));

jest.mock('../../../../server/modules/affiliates/services/affiliates.service', () => ({
  affiliatesService: {
    getAffiliateById: (...args: any[]) => mockGetAffiliateById(...args),
    getAffiliateByUserId: (...args: any[]) => mockGetAffiliateByUserId(...args),
    getDefaultAffiliate: (...args: any[]) => mockGetDefaultAffiliate(...args),
    listReferrals: (...args: any[]) => mockListReferrals(...args),
    listPayouts: (...args: any[]) => mockListPayouts(...args),
    listCommissions: (...args: any[]) => mockListCommissions(...args),
  },
  formatAffiliate: (a: any) => ({
    ...a,
    company_name: a.companyName,
    referral_code: a.referralCode,
    total_referrals: a.totalReferrals ?? 0,
    total_commission: Number(a.totalCommission ?? 0),
    total_paid: Number(a.totalPaid ?? 0),
  }),
  formatReferral: (r: any) => ({
    ...r,
    affiliate_id: r.affiliateId,
    enterprise_id: r.enterpriseId,
    referral_code: r.referralCode,
    enterprise_name: r.enterpriseName,
  }),
  formatPayout: (p: any) => ({
    ...p,
    affiliate_id: p.affiliateId,
    total_amount: Number(p.totalAmount ?? 0),
    commission_ids: p.commissionIds ?? [],
    payment_method: p.paymentMethod,
  }),
  formatCommission: (c: any) => ({
    ...c,
    affiliate_id: c.affiliateId,
    enterprise_id: c.enterpriseId,
    base_amount: Number(c.baseAmount ?? 0),
    commission_amount: Number(c.commissionAmount ?? 0),
    commission_rate: Number(c.commissionRate ?? 0),
  }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const affiliatesRouter = require('../../../../server/modules/affiliates/routes/index').default;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/affiliates', affiliatesRouter);
  return app;
}

const mockAffiliate = {
  id: 1,
  userId: 10,
  name: 'Corretor Parceiro Exemplo',
  email: 'parceiro@rsv360.com.br',
  companyName: 'Parceiro Viagens LTDA',
  referralCode: 'REF-RSV-100',
  status: 'active',
  totalReferrals: 5,
  totalCommission: '1500.00',
  totalPaid: '1000.00',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const mockReferralList = [
  {
    id: 101,
    affiliateId: 1,
    enterpriseId: 2,
    referralCode: 'REF-RSV-100',
    status: 'active',
    enterpriseName: 'Hotel Privé das Thermas',
    startedAt: new Date('2026-02-01T00:00:00.000Z'),
  },
];

const mockPayoutList = [
  {
    id: 201,
    affiliateId: 1,
    totalAmount: '500.00',
    commissionIds: [1, 2],
    paymentMethod: 'pix',
    status: 'paid',
    createdAt: new Date('2026-02-15T00:00:00.000Z'),
    paidAt: new Date('2026-02-16T00:00:00.000Z'),
  },
];

const mockCommissionList = [
  {
    id: 301,
    affiliateId: 1,
    enterpriseId: 2,
    baseAmount: '2500.00',
    commissionAmount: '500.00',
    commissionRate: '20.00',
    periodStart: '2026-02-01',
    periodEnd: '2026-02-28',
    status: 'approved',
    enterpriseName: 'Hotel Privé das Thermas',
    createdAt: new Date('2026-02-10T00:00:00.000Z'),
  },
];

describe('Affiliates Routes /api/v1/affiliates (Issue #34)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/affiliates/me', () => {
    it('retorna perfil do afiliado no envelope canônico', async () => {
      mockGetDefaultAffiliate.mockResolvedValueOnce(mockAffiliate);

      const res = await request(buildApp()).get('/api/v1/affiliates/me');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.error).toBeNull();
      expect(res.body.data.id).toBe(1);
      expect(res.body.data.name).toBe('Corretor Parceiro Exemplo');
      expect(res.body.data.referral_code).toBe('REF-RSV-100');
    });

    it('retorna 404 estruturado caso nenhum afiliado seja encontrado', async () => {
      mockGetDefaultAffiliate.mockResolvedValueOnce(null);

      const res = await request(buildApp()).get('/api/v1/affiliates/me');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toBe('Afiliado não encontrado');
    });
  });

  describe('GET /api/v1/affiliates/:id', () => {
    it('retorna afiliado existente com 200 e envelope canônico', async () => {
      mockGetAffiliateById.mockResolvedValueOnce(mockAffiliate);

      const res = await request(buildApp()).get('/api/v1/affiliates/1');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Corretor Parceiro Exemplo');
      expect(mockGetAffiliateById).toHaveBeenCalledWith(1);
    });

    it('retorna 404 estruturado com meta.affiliateId caso não exista', async () => {
      mockGetAffiliateById.mockResolvedValueOnce(null);

      const res = await request(buildApp()).get('/api/v1/affiliates/999');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toBe('Afiliado não encontrado');
      expect(res.body.meta?.affiliateId).toBe(999);
    });

    it('retorna 400 se o ID for inválido', async () => {
      const res = await request(buildApp()).get('/api/v1/affiliates/invalid-id');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toBe('ID de afiliado inválido');
    });
  });

  describe('GET /api/v1/affiliates/referrals e /:id/referrals', () => {
    it('lista referências via /referrals no envelope canônico', async () => {
      mockGetDefaultAffiliate.mockResolvedValueOnce(mockAffiliate);
      mockListReferrals.mockResolvedValueOnce(mockReferralList);

      const res = await request(buildApp()).get('/api/v1/affiliates/referrals');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].enterprise_name).toBe('Hotel Privé das Thermas');
      expect(res.body.data[0].referral_code).toBe('REF-RSV-100');
    });

    it('lista referências via /:id/referrals para afiliado específico', async () => {
      mockGetAffiliateById.mockResolvedValueOnce(mockAffiliate);
      mockListReferrals.mockResolvedValueOnce(mockReferralList);

      const res = await request(buildApp()).get('/api/v1/affiliates/1/referrals');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data[0].affiliate_id).toBe(1);
      expect(mockListReferrals).toHaveBeenCalledWith(1);
    });

    it('retorna 404 estruturado em /:id/referrals quando o afiliado não existe', async () => {
      mockGetAffiliateById.mockResolvedValueOnce(null);

      const res = await request(buildApp()).get('/api/v1/affiliates/999/referrals');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toBe('Afiliado não encontrado');
    });
  });

  describe('GET /api/v1/affiliates/payouts e /:id/payouts', () => {
    it('lista pagamentos via /payouts no envelope canônico', async () => {
      mockGetDefaultAffiliate.mockResolvedValueOnce(mockAffiliate);
      mockListPayouts.mockResolvedValueOnce(mockPayoutList);

      const res = await request(buildApp()).get('/api/v1/affiliates/payouts');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data[0].total_amount).toBe(500);
      expect(res.body.data[0].payment_method).toBe('pix');
    });

    it('retorna 404 estruturado em /:id/payouts quando o afiliado não existe', async () => {
      mockGetAffiliateById.mockResolvedValueOnce(null);

      const res = await request(buildApp()).get('/api/v1/affiliates/999/payouts');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toBe('Afiliado não encontrado');
    });
  });

  describe('GET /api/v1/affiliates/commissions e /:id/commissions', () => {
    it('lista comissões via /commissions no envelope canônico', async () => {
      mockGetDefaultAffiliate.mockResolvedValueOnce(mockAffiliate);
      mockListCommissions.mockResolvedValueOnce(mockCommissionList);

      const res = await request(buildApp()).get('/api/v1/affiliates/commissions');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data[0].commission_amount).toBe(500);
    });

    it('retorna 404 estruturado em /:id/commissions quando o afiliado não existe', async () => {
      mockGetAffiliateById.mockResolvedValueOnce(null);

      const res = await request(buildApp()).get('/api/v1/affiliates/999/commissions');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error).toBe('Afiliado não encontrado');
    });
  });
});
