/**
 * Testes das rotas /api/split-marketplace/* com o Envelope Canônico (Issue #33)
 * Formato padrão: { data, error, meta: { timestamp, version } }
 */
import type { NextRequest } from 'next/server';

const mockAdvancedAuth = jest.fn();
jest.mock('@/lib/advanced-auth', () => ({
  advancedAuthMiddleware: (...args: unknown[]) => mockAdvancedAuth(...args),
}));

const mockListReceivers = jest.fn();
const mockCreateReceiver = jest.fn();
const mockUpdateReceiver = jest.fn();
const mockGetSplitRules = jest.fn();
const mockUpdateSplitRule = jest.fn();
const mockCalculateSplit = jest.fn();
const mockRecordSplitTransaction = jest.fn();

jest.mock('@/lib/marketplace-split/marketplace-split-service', () => ({
  listReceivers: (...args: unknown[]) => mockListReceivers(...args),
  createReceiver: (...args: unknown[]) => mockCreateReceiver(...args),
  updateReceiver: (...args: unknown[]) => mockUpdateReceiver(...args),
  getSplitRules: (...args: unknown[]) => mockGetSplitRules(...args),
  updateSplitRule: (...args: unknown[]) => mockUpdateSplitRule(...args),
  calculateSplit: (...args: unknown[]) => mockCalculateSplit(...args),
  recordSplitTransaction: (...args: unknown[]) => mockRecordSplitTransaction(...args),
}));

const mockSuggestSplit = jest.fn();
const mockSuggestSplitWithAI = jest.fn();
jest.mock('@/lib/marketplace-split/split-suggestion-service', () => ({
  suggestSplit: (...args: unknown[]) => mockSuggestSplit(...args),
  suggestSplitWithAI: (...args: unknown[]) => mockSuggestSplitWithAI(...args),
}));

const mockCreatePixPaymentWithSplit = jest.fn();
const mockCreateCardPaymentWithSplit = jest.fn();
jest.mock('@/lib/marketplace-split/mercadopago-split-adapter', () => ({
  createPixPaymentWithSplit: (...args: unknown[]) => mockCreatePixPaymentWithSplit(...args),
  createCardPaymentWithSplit: (...args: unknown[]) => mockCreateCardPaymentWithSplit(...args),
}));

function createMockRequest(options: {
  url?: string;
  body?: Record<string, unknown>;
}): NextRequest {
  const url = options.url || 'http://localhost:3000/api/split-marketplace';
  return {
    url,
    json: async () => options.body || {},
    headers: {
      get: () => null,
    },
    cookies: { get: () => undefined },
  } as unknown as NextRequest;
}

describe('Split Marketplace API Envelope Routes (Issue #33)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/split-marketplace/config', () => {
    it('returns 401 in canonical envelope when unauthenticated', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: null, error: 'Token inválido' });
      const { GET } = await import('@/app/api/split-marketplace/config/route');

      const req = createMockRequest({ url: 'http://localhost:3000/api/split-marketplace/config' });
      const res = await GET(req);

      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.data).toBeNull();
      expect(json.error).toBe('Token inválido');
      expect(json.meta.timestamp).toBeDefined();
    });

    it('returns 200 with receivers and rules wrapped in canonical envelope', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1, role: 'admin' }, error: null });
      mockListReceivers.mockResolvedValueOnce([{ id: 1, name: 'Parceiro Hotel' }]);
      mockGetSplitRules.mockResolvedValueOnce([{ id: 1, platform_pct: 10, partner_pct: 90 }]);

      const { GET } = await import('@/app/api/split-marketplace/config/route');
      const req = createMockRequest({ url: 'http://localhost:3000/api/split-marketplace/config' });
      const res = await GET(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.error).toBeNull();
      expect(json.data.receivers).toHaveLength(1);
      expect(json.data.rules).toHaveLength(1);
      expect(json.meta.timestamp).toBeDefined();
      expect(json.meta.version).toBe('1.0.0');
    });
  });

  describe('POST /api/split-marketplace/config', () => {
    it('returns 201 with created receiver in canonical envelope', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1, role: 'admin' }, error: null });
      mockCreateReceiver.mockResolvedValueOnce({ id: 10, name: 'Novo Recebedor', type: 'partner' });

      const { POST } = await import('@/app/api/split-marketplace/config/route');
      const req = createMockRequest({
        body: {
          action: 'create_receiver',
          type: 'partner',
          name: 'Novo Recebedor',
        },
      });
      const res = await POST(req);

      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.error).toBeNull();
      expect(json.data.id).toBe(10);
      expect(json.data.name).toBe('Novo Recebedor');
      expect(json.meta.timestamp).toBeDefined();
    });

    it('returns 400 when type is missing on create_receiver', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1, role: 'admin' }, error: null });

      const { POST } = await import('@/app/api/split-marketplace/config/route');
      const req = createMockRequest({
        body: {
          action: 'create_receiver',
        },
      });
      const res = await POST(req);

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.data).toBeNull();
      expect(json.error).toBe('type é obrigatório');
      expect(json.meta.timestamp).toBeDefined();
    });
  });

  describe('POST /api/split-marketplace/suggest', () => {
    it('returns 200 with suggestion wrapped in canonical envelope', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1 }, error: null });
      mockSuggestSplit.mockResolvedValueOnce({
        platform_pct: 15,
        partner_pct: 85,
        confidence: 0.9,
      });

      const { POST } = await import('@/app/api/split-marketplace/suggest/route');
      const req = createMockRequest({
        body: {
          receiver_id: 5,
          service_type: 'rent',
        },
      });
      const res = await POST(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.error).toBeNull();
      expect(json.data.platform_pct).toBe(15);
      expect(json.meta.timestamp).toBeDefined();
    });

    it('returns 400 for invalid service_type in canonical envelope', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1 }, error: null });

      const { POST } = await import('@/app/api/split-marketplace/suggest/route');
      const req = createMockRequest({
        body: {
          service_type: 'invalid_type',
        },
      });
      const res = await POST(req);

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.data).toBeNull();
      expect(json.error).toBe('service_type inválido');
      expect(json.meta.timestamp).toBeDefined();
    });
  });

  describe('POST /api/split-marketplace/process', () => {
    it('returns 400 when total_amount is invalid', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1 }, error: null });

      const { POST } = await import('@/app/api/split-marketplace/process/route');
      const req = createMockRequest({
        body: {
          total_amount: -50,
          payer: { email: 'a@b.com', first_name: 'Ana' },
        },
      });
      const res = await POST(req);

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.data).toBeNull();
      expect(json.error).toContain('total_amount é obrigatório');
      expect(json.meta.timestamp).toBeDefined();
    });

    it('returns 200 with processed payment and split in canonical envelope', async () => {
      mockAdvancedAuth.mockResolvedValueOnce({ user: { id: 1 }, error: null });
      mockCalculateSplit.mockResolvedValueOnce({
        platform_amount: 100,
        platform_pct: 10,
        total_partner_amount: 900,
        allocations: [{ receiver_id: 2, amount: 900, pct: 90 }],
      });
      mockCreatePixPaymentWithSplit.mockResolvedValueOnce({
        id: 'mp-pay-999',
        status: 'approved',
      });
      mockRecordSplitTransaction.mockResolvedValueOnce({ id: 'tx-1' });

      const { POST } = await import('@/app/api/split-marketplace/process/route');
      const req = createMockRequest({
        body: {
          total_amount: 1000,
          service_type: 'rent',
          payment_method: 'pix',
          payer: { email: 'guest@rsv360.com', first_name: 'Carlos' },
        },
      });
      const res = await POST(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.error).toBeNull();
      expect(json.data.payment.id).toBe('mp-pay-999');
      expect(json.data.split.platform_amount).toBe(100);
      expect(json.meta.timestamp).toBeDefined();
    });
  });
});
