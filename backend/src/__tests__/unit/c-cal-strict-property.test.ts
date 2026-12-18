/**
 * C-cal — calendar / forecast / KPIs / engine / comparison / getActiveRules
 * must isolate by property_id. Null is not global.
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
import { pricingRulesService } from '../../../../server/modules/revenue/services/pricing-rules.service';
import { pricingEngineService } from '../../../../server/modules/revenue/services/pricing-engine.service';

const REPO_SRC = join(__dirname, '../../../../server/modules/revenue/db/revenue.repository.ts');
const CAL_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/rate-calendar.routes.ts');
const FORECAST_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/forecast.routes.ts');
const KPI_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/kpis.routes.ts');
const ENGINE_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/engine.routes.ts');
const COMPETITOR_ROUTES_SRC = join(__dirname, '../../../../server/modules/revenue/routes/competitor.routes.ts');

const DATE = '2026-12-18';

async function seedCalendar(propertyId: number | undefined, finalPrice: number) {
  if (propertyId == null) {
    await revenueRepository.appendMemoryCalendar({
      id: 9000 + finalPrice,
      room_type_id: 1,
      date: DATE,
      base_price: 100,
      calculated_price: finalPrice,
      manual_override: false,
      final_price: finalPrice,
      applied_rules: [],
      updated_at: `${DATE}T00:00:00.000Z`,
    });
    return;
  }
  return revenueRepository.upsertRateEntry({
    room_type_id: 1,
    date: DATE,
    base_price: 100,
    calculated_price: finalPrice,
    final_price: finalPrice,
    property_id: propertyId,
  });
}

async function seedForecast(propertyId: number | undefined, predictedOccupancy: number) {
  if (propertyId == null) {
    await revenueRepository.appendMemoryForecast({
      id: 8000 + predictedOccupancy,
      date: DATE,
      room_type_id: 1,
      predicted_occupancy: predictedOccupancy,
      predicted_demand: predictedOccupancy,
      confidence: 0.5,
      seasonality_factor: 1,
      day_of_week_factor: 1,
      trend_factor: 1,
      events: [],
      generated_at: `${DATE}T00:00:00.000Z`,
    });
    return;
  }
  await revenueRepository.saveForecast([
    {
      date: DATE,
      room_type_id: 1,
      predicted_occupancy: predictedOccupancy,
      predicted_demand: predictedOccupancy,
      confidence: 0.5,
      seasonality_factor: 1,
      day_of_week_factor: 1,
      trend_factor: 1,
      property_id: propertyId,
    },
  ]);
}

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

describe('C-cal — repository isolation 5 vs 9', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
  });

  it('listRateCalendar(property 5) exclui 9 e linhas sem property_id', async () => {
    await seedCalendar(5, 150);
    await seedCalendar(9, 900);
    await seedCalendar(undefined, 50);
    const rows = await revenueRepository.listRateCalendar(DATE, DATE, 1, 5);
    expect(rows.map((row) => row.final_price)).toEqual([150]);
    expect(rows.every((row) => Number(row.property_id) === 5)).toBe(true);
  });

  it('override de property 5 no mesmo room_type+date não altera a linha de 9', async () => {
    await seedCalendar(5, 150);
    await seedCalendar(9, 900);
    await revenueRepository.overridePrice(1, DATE, 111, 5);
    const p9 = await revenueRepository.listRateCalendar(DATE, DATE, 1, 9);
    expect(p9).toHaveLength(1);
    expect(p9[0].final_price).toBe(900);
    const p5 = await revenueRepository.listRateCalendar(DATE, DATE, 1, 5);
    expect(p5[0].final_price).toBe(111);
  });

  it('getForecast(property 5) exclui 9 e linhas sem property_id', async () => {
    await seedForecast(5, 40);
    await seedForecast(9, 90);
    await seedForecast(undefined, 10);
    const rows = await revenueRepository.getForecast(DATE, DATE, 5);
    expect(rows.map((row) => row.predicted_occupancy)).toEqual([40]);
  });

  it('saveForecast de 5 no mesmo date+room_type não sobrescreve 9', async () => {
    await seedForecast(5, 40);
    await seedForecast(9, 90);
    await seedForecast(5, 41);
    const p9 = await revenueRepository.getForecast(DATE, DATE, 9);
    expect(p9[0].predicted_occupancy).toBe(90);
  });

  it('getActiveRules(property 5) exclui regras de 9 e regras sem property_id', async () => {
    await revenueRepository.createRule({
      name: 'P5',
      rule_type: 'OCCUPANCY',
      adjustment_value: 10,
      conditions: { occupancy_min: 0 },
      property_id: 5,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'P9',
      rule_type: 'OCCUPANCY',
      adjustment_value: 80,
      conditions: { occupancy_min: 0 },
      property_id: 9,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'NULL',
      rule_type: 'OCCUPANCY',
      adjustment_value: 50,
      conditions: { occupancy_min: 0 },
      is_active: true,
    });
    const rules = await revenueRepository.getActiveRules(1, undefined, 5);
    expect(rules.map((rule) => rule.name)).toEqual(['P5']);
  });

  it('getBookings / getTotalRevenue de 5 ignoram reservas de 9 e sem property_id', async () => {
    await revenueRepository.replaceMemoryBookings([
      { id: 1, property_id: 5, amount: 100, status: 'confirmed', created_at: `${DATE}T00:00:00.000Z`, check_in_date: DATE, check_out_date: '2026-12-19' },
      { id: 2, property_id: 9, amount: 900, status: 'confirmed', created_at: `${DATE}T00:00:00.000Z`, check_in_date: DATE, check_out_date: '2026-12-19' },
      { id: 3, amount: 50, status: 'confirmed', created_at: `${DATE}T00:00:00.000Z`, check_in_date: DATE, check_out_date: '2026-12-19' },
    ]);
    const bookings = await revenueRepository.getBookings(5);
    expect(bookings).toHaveLength(1);
    expect(Number((bookings[0] as { amount?: number }).amount)).toBe(100);
    expect(await revenueRepository.getTotalRevenue(DATE, DATE, 5)).toBe(100);
  });

  it('getTotalRooms(property 5) conta só quartos de 5', async () => {
    await revenueRepository.upsertRoom({ id: 1, name: 'P5', property_id: 5 });
    await revenueRepository.upsertRoom({ id: 2, name: 'P9', property_id: 9 });
    await revenueRepository.upsertRoom({ id: 3, name: 'NULL' });
    expect(await revenueRepository.getTotalRooms(5)).toBe(1);
  });

  it('getCompetitorRatesForDate(property 5) exclui 9 e sem property_id', async () => {
    await revenueRepository.createCompetitorRate({ competitor_name: 'P5', date: DATE, price: 100, property_id: 5 });
    await revenueRepository.createCompetitorRate({ competitor_name: 'P9', date: DATE, price: 900, property_id: 9 });
    await revenueRepository.createCompetitorRate({ competitor_name: 'NULL', date: DATE, price: 50 });
    const rows = await revenueRepository.getCompetitorRatesForDate(DATE, 5);
    expect(rows.map((row) => row.competitor_name)).toEqual(['P5']);
  });
});

describe('C-cal — engine / getActiveRules service', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
    await revenueRepository.createRule({
      name: 'P5-zero',
      rule_type: 'OCCUPANCY',
      adjustment_type: 'percentage',
      adjustment_value: 0,
      conditions: { occupancy_min: 0 },
      property_id: 5,
      is_active: true,
      priority: 1,
    });
    await revenueRepository.createRule({
      name: 'P9-double',
      rule_type: 'OCCUPANCY',
      adjustment_type: 'percentage',
      adjustment_value: 100,
      conditions: { occupancy_min: 0 },
      property_id: 9,
      is_active: true,
      priority: 1,
    });
    await revenueRepository.createRule({
      name: 'NULL-half',
      rule_type: 'OCCUPANCY',
      adjustment_type: 'percentage',
      adjustment_value: 50,
      conditions: { occupancy_min: 0 },
      is_active: true,
      priority: 1,
    });
  });

  it('pricingRulesService.getActiveRules(5) não devolve P9 nem NULL', async () => {
    const rules = await pricingRulesService.getActiveRules(1, undefined, 5);
    expect(rules.map((rule) => rule.name)).toEqual(['P5-zero']);
  });

  it('calculateDynamicPrice de property 5 não aplica regra de 9 nem NULL', async () => {
    const result = await pricingEngineService.calculateDynamicPrice(1, DATE, {
      basePrice: 100,
      occupancyRate: 50,
      propertyId: 5,
    });
    expect(result.calculatedPrice).toBe(100);
    expect(result.appliedRules.map((rule) => rule.rule_name)).toEqual(['P5-zero']);
  });
});

describe('C-cal — HTTP tenant bind', () => {
  beforeEach(async () => {
    await revenueRepository.resetMemory();
  });

  it('GET /calendar sem propertyId → 403 PROPERTY_CONTEXT_REQUIRED', async () => {
    const res = await request(buildRevenueApp()).get(`/api/revenue/calendar?start=${DATE}&end=${DATE}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
  });

  it('GET /calendar property 5 ignora query property_id=9 e não devolve 9 nem NULL', async () => {
    await seedCalendar(5, 150);
    await seedCalendar(9, 900);
    await seedCalendar(undefined, 50);
    const res = await request(buildRevenueApp(5)).get(`/api/revenue/calendar?start=${DATE}&end=${DATE}&property_id=9`);
    expect(res.status).toBe(200);
    const prices = (res.body.data as Array<{ final_price: number; property_id?: number }>).map((row) => row.final_price);
    expect(prices).toEqual([150]);
  });

  it('PUT /calendar/override de 5 não altera preço de 9', async () => {
    await seedCalendar(5, 150);
    await seedCalendar(9, 900);
    const put = await request(buildRevenueApp(5))
      .put('/api/revenue/calendar/override')
      .send({ roomTypeId: 1, date: DATE, price: 111 });
    expect(put.status).toBe(200);
    const p9 = await request(buildRevenueApp(9)).get(`/api/revenue/calendar?start=${DATE}&end=${DATE}`);
    expect(p9.status).toBe(200);
    expect((p9.body.data as Array<{ final_price: number }>)[0].final_price).toBe(900);
  });

  it('GET /forecast property 5 não devolve previsão de 9', async () => {
    await seedForecast(5, 40);
    await seedForecast(9, 90);
    await seedForecast(undefined, 10);
    const res = await request(buildRevenueApp(5)).get(`/api/revenue/forecast?start=${DATE}&end=${DATE}&property_id=9`);
    expect(res.status).toBe(200);
    const occupancies = (res.body.data as Array<{ predicted_occupancy: number }>).map((row) => row.predicted_occupancy);
    expect(occupancies).toEqual([40]);
  });

  it('GET /kpis property 5 não soma receita de 9', async () => {
    await revenueRepository.replaceMemoryBookings([
      { id: 1, property_id: 5, amount: 100, status: 'confirmed', created_at: `${DATE}T00:00:00.000Z`, check_in_date: DATE, check_out_date: '2026-12-19' },
      { id: 2, property_id: 9, amount: 900, status: 'confirmed', created_at: `${DATE}T00:00:00.000Z`, check_in_date: DATE, check_out_date: '2026-12-19' },
    ]);
    await revenueRepository.upsertRoom({ id: 1, name: 'P5', property_id: 5 });
    await revenueRepository.upsertRoom({ id: 2, name: 'P9', property_id: 9 });
    const res = await request(buildRevenueApp(5)).get(`/api/revenue/kpis?start=${DATE}&end=${DATE}&property_id=9`);
    expect(res.status).toBe(200);
    expect(res.body.data.total_revenue).toBe(100);
    expect(res.body.data.rooms_available).toBe(1);
  });

  it('POST /engine/calculate property 5 não aplica regra de 9', async () => {
    await revenueRepository.createRule({
      name: 'P5-zero',
      rule_type: 'OCCUPANCY',
      adjustment_type: 'percentage',
      adjustment_value: 0,
      conditions: { occupancy_min: 0 },
      property_id: 5,
      is_active: true,
    });
    await revenueRepository.createRule({
      name: 'P9-double',
      rule_type: 'OCCUPANCY',
      adjustment_type: 'percentage',
      adjustment_value: 100,
      conditions: { occupancy_min: 0 },
      property_id: 9,
      is_active: true,
    });
    const res = await request(buildRevenueApp(5))
      .post('/api/revenue/engine/calculate')
      .send({ roomTypeId: 1, date: DATE, basePrice: 100, occupancyRate: 50 });
    expect(res.status).toBe(200);
    expect(res.body.data.calculatedPrice).toBe(100);
    const names = (res.body.data.appliedRules as Array<{ rule_name: string }>).map((rule) => rule.rule_name);
    expect(names).toEqual(['P5-zero']);
  });

  it('GET /competitors/comparison property 5 usa só taxas de 5', async () => {
    await revenueRepository.createCompetitorRate({ competitor_name: 'P5', date: DATE, price: 100, property_id: 5 });
    await revenueRepository.createCompetitorRate({ competitor_name: 'P9', date: DATE, price: 900, property_id: 9 });
    const res = await request(buildRevenueApp(5)).get(`/api/revenue/competitors/comparison?start=${DATE}&end=${DATE}&property_id=9`);
    expect(res.status).toBe(200);
    expect(res.body.data.competitorAvgs[0]).toBe(100);
  });
});

describe('C-cal — static contract', () => {
  it('listRateCalendar / getForecast / getActiveRules exigem match estrito de property_id', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    const calendar = src.slice(src.indexOf('async listRateCalendar'), src.indexOf('async getRateCalendar'));
    const forecast = src.slice(src.indexOf('async getForecast'), src.indexOf('async saveForecast'));
    const active = src.slice(src.indexOf('async getActiveRules'), src.indexOf('async listRateCalendar'));
    expect(calendar).toMatch(/matchesPropertyId/);
    expect(forecast).toMatch(/matchesPropertyId/);
    expect(active).toMatch(/property_id/);
  });

  it('upsert de calendário chaveia room_type + date + property_id', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    const body = src.slice(src.indexOf('async upsertRateEntry'), src.indexOf('async bulkUpsertRateEntries'));
    expect(body).toMatch(/property_id/);
    expect(body).toMatch(/calendarSameTenant|matchesPropertyId/);
  });

  it('rotas C-cal leem req.propertyId e ignoram query.property_id', () => {
    for (const file of [CAL_ROUTES_SRC, FORECAST_ROUTES_SRC, KPI_ROUTES_SRC, ENGINE_ROUTES_SRC]) {
      const src = readFileSync(file, 'utf8');
      expect(src).toMatch(/propertyId/);
      expect(src).not.toMatch(/query\.property_id/);
    }
    const comparison = readFileSync(COMPETITOR_ROUTES_SRC, 'utf8');
    const start = comparison.indexOf("router.get('/comparison'");
    const end = comparison.indexOf("router.get('/summary'");
    expect(comparison.slice(start, end)).toMatch(/propertyId/);
  });
});
