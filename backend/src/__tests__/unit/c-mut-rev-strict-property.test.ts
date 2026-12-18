/**
 * C-mut-rev — revenue ID mutations must stay on the authenticated property_id.
 * Null property_id is not global. Property 5 cannot alter property 9.
 *
 * WHAT IS REAL: RevenueRepository memory path + revenue router.
 * WHAT IS SUBSTITUTED: authenticateJwt / requireRole / requireRevenueManager.
 * No production DDL. NODE_ENV=test keeps revenue DB unavailable → memory.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { revenueRepository } from '../../../../server/modules/revenue/db/revenue.repository';

const RULES_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/pricing-rules.routes.ts');
const COMPETITOR_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/competitor.routes.ts');
const REPO_SRC = join(__dirname, '../../../../server/modules/revenue/db/revenue.repository.ts');

jest.mock('../../../../server/middleware/auth.middleware', () => ({
  authenticateJwt: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    (req as { user: { id: number; role: string } }).user = { id: 1, role: 'admin' };
    next();
  },
  requireRole: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

jest.mock('../../../../server/modules/membership/revenue.guard', () => ({
  requireRevenueManager: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const revenueRouter = require('../../../../server/modules/revenue/routes').default
  ?? require('../../../../server/modules/revenue/routes');

function buildRevenueApp(propertyId?: number) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (propertyId != null) (req as { propertyId?: number }).propertyId = propertyId;
    next();
  });
  app.use('/api/revenue', revenueRouter);
  return app;
}

async function seedRules() {
  const p5 = await revenueRepository.createRule({
    name: 'P5',
    rule_type: 'OCCUPANCY',
    adjustment_type: 'percentage',
    adjustment_value: 10,
    conditions: { occupancy_min: 0 },
    property_id: 5,
    is_active: true,
    priority: 1,
  });
  const p9 = await revenueRepository.createRule({
    name: 'P9',
    rule_type: 'OCCUPANCY',
    adjustment_type: 'percentage',
    adjustment_value: 10,
    conditions: { occupancy_min: 0 },
    property_id: 9,
    is_active: true,
    priority: 7,
  });
  const nil = await revenueRepository.createRule({
    name: 'NULL',
    rule_type: 'OCCUPANCY',
    adjustment_type: 'percentage',
    adjustment_value: 10,
    conditions: { occupancy_min: 0 },
    is_active: true,
    priority: 3,
  });
  return { p5, p9, nil };
}

async function seedRates() {
  const p5 = await revenueRepository.createCompetitorRate({
    competitor_name: 'Hotel-P5',
    date: '2026-12-18',
    price: 100,
    property_id: 5,
  });
  const p9 = await revenueRepository.createCompetitorRate({
    competitor_name: 'Hotel-P9',
    date: '2026-12-18',
    price: 900,
    property_id: 9,
  });
  const nil = await revenueRepository.createCompetitorRate({
    competitor_name: 'Hotel-NULL',
    date: '2026-12-18',
    price: 50,
  });
  return { p5, p9, nil };
}

describe('C-mut-rev — rules ID mutations 5 vs 9', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
  });

  it('PUT /rules/:id da property 9 como tenant 5 devolve 404 e não altera P9', async () => {
    const { p9 } = await seedRules();
    const res = await request(buildRevenueApp(5))
      .put(`/api/revenue/rules/${p9.id}`)
      .send({ name: 'HACKED', adjustment_value: 99 });
    expect(res.status).toBe(404);
    const still = await revenueRepository.getRuleById(p9.id);
    expect(still?.name).toBe('P9');
    expect(still?.adjustment_value).toBe(10);
    expect(still?.property_id).toBe(9);
  });

  it('DELETE /rules/:id da property 9 como tenant 5 devolve 404 e P9 permanece', async () => {
    const { p9 } = await seedRules();
    const res = await request(buildRevenueApp(5)).delete(`/api/revenue/rules/${p9.id}`);
    expect(res.status).toBe(404);
    const still = await revenueRepository.getRuleById(p9.id);
    expect(still?.name).toBe('P9');
  });

  it('PUT /rules/:id/toggle da property 9 como tenant 5 devolve 404 e P9 continua ativa', async () => {
    const { p9 } = await seedRules();
    const res = await request(buildRevenueApp(5))
      .put(`/api/revenue/rules/${p9.id}/toggle`)
      .send({ is_active: false });
    expect(res.status).toBe(404);
    const still = await revenueRepository.getRuleById(p9.id);
    expect(still?.is_active).toBe(true);
  });

  it('PUT /rules/reorder com id da property 9 não altera prioridade de P9', async () => {
    const { p5, p9 } = await seedRules();
    const res = await request(buildRevenueApp(5))
      .put('/api/revenue/rules/reorder')
      .send({ ruleIds: [p9.id, p5.id] });
    expect(res.status).toBe(404);
    const still = await revenueRepository.getRuleById(p9.id);
    expect(still?.priority).toBe(7);
  });

  it('PUT /rules/:id de regra sem property_id devolve 404', async () => {
    const { nil } = await seedRules();
    const res = await request(buildRevenueApp(5))
      .put(`/api/revenue/rules/${nil.id}`)
      .send({ name: 'HACKED-NULL' });
    expect(res.status).toBe(404);
    const still = await revenueRepository.getRuleById(nil.id);
    expect(still?.name).toBe('NULL');
  });

  it('DELETE da própria regra P5 não reordena prioridade de P9', async () => {
    const { p5, p9 } = await seedRules();
    const res = await request(buildRevenueApp(5)).delete(`/api/revenue/rules/${p5.id}`);
    expect(res.status).toBe(200);
    const still = await revenueRepository.getRuleById(p9.id);
    expect(still?.priority).toBe(7);
  });
});

describe('C-mut-rev — competitor ID mutations 5 vs 9', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
  });

  it('PUT /competitors/:id da property 9 como tenant 5 devolve 404 e não altera P9', async () => {
    const { p9 } = await seedRates();
    const res = await request(buildRevenueApp(5))
      .put(`/api/revenue/competitors/${p9.id}`)
      .send({ price: 1, competitor_name: 'HACKED' });
    expect(res.status).toBe(404);
    const listed = await revenueRepository.listCompetitorRates({ property_id: 9 });
    expect(listed[0]?.competitor_name).toBe('Hotel-P9');
    expect(listed[0]?.price).toBe(900);
  });

  it('DELETE /competitors/:id da property 9 como tenant 5 devolve 404 e P9 permanece', async () => {
    const { p9 } = await seedRates();
    const res = await request(buildRevenueApp(5)).delete(`/api/revenue/competitors/${p9.id}`);
    expect(res.status).toBe(404);
    const listed = await revenueRepository.listCompetitorRates({ property_id: 9 });
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(p9.id);
  });

  it('PUT /competitors/:id sem property_id devolve 404', async () => {
    const { nil } = await seedRates();
    const res = await request(buildRevenueApp(5))
      .put(`/api/revenue/competitors/${nil.id}`)
      .send({ price: 1 });
    expect(res.status).toBe(404);
    const all = await revenueRepository.listCompetitorRates();
    const still = all.find((row) => row.id === nil.id);
    expect(still?.price).toBe(50);
  });

  it('POST /competitors/bulk com property_id 9 nas entries grava só no tenant 5', async () => {
    const res = await request(buildRevenueApp(5))
      .post('/api/revenue/competitors/bulk')
      .send({
        entries: [
          { competitor_name: 'Bulk-P5', date: '2026-12-18', price: 111, property_id: 9 },
        ],
      });
    expect(res.status).toBe(200);
    const p5 = await revenueRepository.listCompetitorRates({ property_id: 5 });
    const p9 = await revenueRepository.listCompetitorRates({ property_id: 9 });
    expect(p5.map((row) => row.competitor_name)).toEqual(['Bulk-P5']);
    expect(p9).toHaveLength(0);
  });
});

describe('C-mut-rev — repository fail-closed', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
  });

  it('updateRule com property 5 não altera regra da 9', async () => {
    const { p9 } = await seedRules();
    const updated = await revenueRepository.updateRule(p9.id, { name: 'HACKED' }, 5);
    expect(updated).toBeNull();
    const still = await revenueRepository.getRuleById(p9.id);
    expect(still?.name).toBe('P9');
  });

  it('deleteCompetitorRate com property 5 não apaga rate da 9', async () => {
    const { p9 } = await seedRates();
    const deleted = await revenueRepository.deleteCompetitorRate(p9.id, 5);
    expect(deleted).toBe(false);
    const listed = await revenueRepository.listCompetitorRates({ property_id: 9 });
    expect(listed).toHaveLength(1);
  });
});

describe('C-mut-rev — static contract', () => {
  it('rotas de mutação de rules leem propertyId e passam ao service', () => {
    const src = readFileSync(RULES_ROUTES_SRC, 'utf8');
    expect(src).toMatch(/updateRule\([^)]*tenantPropertyId/);
    expect(src).toMatch(/deleteRule\([^)]*tenantPropertyId/);
    expect(src).toMatch(/toggleRule\([\s\S]*tenantPropertyId/);
    expect(src).toMatch(/reorderRules\([^)]*tenantPropertyId/);
  });

  it('rotas de mutação de competitors leem propertyId', () => {
    const src = readFileSync(COMPETITOR_ROUTES_SRC, 'utf8');
    const put = src.slice(src.indexOf("router.put('/:id'"), src.indexOf("router.delete('/:id'"));
    const del = src.slice(src.indexOf("router.delete('/:id'"));
    expect(put).toMatch(/propertyId/);
    expect(del).toMatch(/propertyId/);
  });

  it('updateRule / deleteRule / updateCompetitorRate / deleteCompetitorRate exigem tenant', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    expect(src.slice(src.indexOf('async updateRule'), src.indexOf('async deleteRule'))).toMatch(/matchesPropertyId|requireRevenuePropertyId/);
    expect(src.slice(src.indexOf('async deleteRule'), src.indexOf('async reorderRules'))).toMatch(/matchesPropertyId|requireRevenuePropertyId/);
    expect(src.slice(src.indexOf('async updateCompetitorRate'), src.indexOf('async deleteCompetitorRate'))).toMatch(/matchesPropertyId|requireRevenuePropertyId/);
    expect(src.slice(src.indexOf('async deleteCompetitorRate'), src.indexOf('async getCompetitorRatesForDate'))).toMatch(/matchesPropertyId|requireRevenuePropertyId/);
  });
});
