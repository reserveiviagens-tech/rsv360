/**
 * C1 — revenue listings: strict property_id (null is not global).
 *
 * WHAT IS REAL: RevenueRepository memory path + revenue router property injector.
 * WHAT IS SUBSTITUTED: authenticateJwt / requireRole / requireRevenueManager.
 * No production DDL. NODE_ENV=test keeps revenue DB unavailable → memory.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { revenueRepository } from '../../../../server/modules/revenue/db/revenue.repository';

const REPO_SRC = join(__dirname, '../../../../server/modules/revenue/db/revenue.repository.ts');
const ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/index.ts');

describe('C1 — revenueRepository.listRules strict property_id', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
    await revenueRepository.createRule({
      name: 'P5',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      property_id: 5,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'P9',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      property_id: 9,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'GLOBAL-NULL',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      is_active: true,
    });
  });

  it('property_id=5 não devolve regra de 9 nem regra sem property_id', async () => {
    const rows = await revenueRepository.listRules({ property_id: 5 });
    expect(rows.map((r) => r.name)).toEqual(['P5']);
  });

  it('property_id=9 isola o outro tenant', async () => {
    const rows = await revenueRepository.listRules({ property_id: 9 });
    expect(rows.map((r) => r.name)).toEqual(['P9']);
  });
});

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

describe('C1 — revenue HTTP tenant bind', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
    await revenueRepository.createRule({
      name: 'P5',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      property_id: 5,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'P9',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      property_id: 9,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'NULL',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      is_active: true,
    });
  });

  it('GET /rules sem propertyId → 403 PROPERTY_CONTEXT_REQUIRED', async () => {
    const res = await request(buildRevenueApp()).get('/api/revenue/rules');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
  });

  it('GET /rules com property 5 ignora query property_id=9', async () => {
    const res = await request(buildRevenueApp(5)).get('/api/revenue/rules?property_id=9');
    expect(res.status).toBe(200);
    const names = (res.body.data as Array<{ name: string }>).map((r) => r.name);
    expect(names).toEqual(['P5']);
    expect(names).not.toContain('P9');
    expect(names).not.toContain('NULL');
  });

  it('GET /rules/:id de outro tenant devolve 404', async () => {
    const listed = await revenueRepository.listRules({ property_id: 9 });
    const foreignId = listed[0]?.id;
    expect(foreignId).toBeDefined();
    const res = await request(buildRevenueApp(5)).get(`/api/revenue/rules/${foreignId}`);
    expect(res.status).toBe(404);
  });

  it('GET /competitors com property 5 ignora query property_id=9', async () => {
    await revenueRepository.resetMemory();
    await revenueRepository.createCompetitorRate({
      competitor_name: 'Hotel-P5',
      date: '2026-12-18',
      price: 100,
      property_id: 5,
    });
    await revenueRepository.createCompetitorRate({
      competitor_name: 'Hotel-P9',
      date: '2026-12-18',
      price: 200,
      property_id: 9,
    });
    await revenueRepository.createCompetitorRate({
      competitor_name: 'Hotel-NULL',
      date: '2026-12-18',
      price: 50,
    });
    const res = await request(buildRevenueApp(5)).get('/api/revenue/competitors?property_id=9');
    expect(res.status).toBe(200);
    const names = (res.body.data as Array<{ competitor_name: string }>).map((r) => r.competitor_name);
    expect(names).toEqual(['Hotel-P5']);
    expect(names).not.toContain('Hotel-P9');
    expect(names).not.toContain('Hotel-NULL');

    const summary = await request(buildRevenueApp(5)).get('/api/revenue/competitors/summary');
    expect(summary.status).toBe(200);
    const summaryNames = (summary.body.data as Array<{ name: string }>).map((r) => r.name);
    expect(summaryNames).toEqual(['Hotel-P5']);
  });
});

describe('C1 — listCompetitorRates strict property_id', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
    await revenueRepository.createCompetitorRate({
      competitor_name: 'Hotel-P5',
      date: '2026-12-18',
      price: 100,
      property_id: 5,
    });
    await revenueRepository.createCompetitorRate({
      competitor_name: 'Hotel-NULL',
      date: '2026-12-18',
      price: 50,
    });
  });

  it('property_id=5 não devolve rate sem property_id', async () => {
    const rows = await revenueRepository.listCompetitorRates({ property_id: 5 });
    expect(rows.map((r) => r.competitor_name)).toEqual(['Hotel-P5']);
  });
});

describe('C1 — static contract', () => {
  it('listRules não inclui property_id null como global', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    const start = src.indexOf('async listRules');
    const end = src.indexOf('async getRuleById', start);
    const body = src.slice(start, end);
    expect(body).toMatch(/matchesPropertyId/);
    expect(body).not.toMatch(/property_id === undefined \|\| rule\.property_id === null/);
  });

  it('router revenue força property_id do contexto', () => {
    const src = readFileSync(ROUTES_SRC, 'utf8');
    expect(src).toMatch(/\bC1\b/);
    expect(src).toMatch(/PROPERTY_CONTEXT_REQUIRED/);
    expect(src).not.toMatch(/property_id \|\| String\(propertyId\)/);
    expect(src).not.toMatch(/req\.query.*property_id\s*=/);
  });

  it('GET /rules lê req.propertyId e ignora query.property_id', () => {
    const src = readFileSync(join(__dirname, '../../../../server/modules/revenue/routes/pricing-rules.routes.ts'), 'utf8');
    expect(src).toMatch(/property_id:\s*tenantPropertyId\(_req\)/);
    expect(src).not.toMatch(/query\.property_id/);
  });
});
