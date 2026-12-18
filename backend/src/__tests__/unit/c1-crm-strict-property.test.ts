/**
 * C1 — CRM listings: strict property_id (null is not global).
 *
 * WHAT IS REAL: CrmRepository memory path + CRM router tenant bind.
 * WHAT IS SUBSTITUTED: authenticateJwt / requireRole / requireCrmManager.
 * No production DDL. NODE_ENV=test keeps CRM in memory fallback.
 * Synthetic names only — no real guest PII.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { crmRepository } from '../../../../server/modules/crm/db/crm.repository';

const REPO_SRC = join(__dirname, '../../../../server/modules/crm/db/crm.repository.ts');
const ROUTES_SRC = join(__dirname, '../../../../server/modules/crm/routes/index.ts');

async function seedTenants() {
  await crmRepository.resetMemory();
  await crmRepository.createProfile({ first_name: 'P5', last_name: 'Guest', property_id: 5 });
  await crmRepository.createProfile({ first_name: 'P9', last_name: 'Guest', property_id: 9 });
  await crmRepository.createProfile({ first_name: 'NULL', last_name: 'Guest' });
  await crmRepository.createCampaign({ name: 'Camp-P5', property_id: 5 });
  await crmRepository.createCampaign({ name: 'Camp-P9', property_id: 9 });
  await crmRepository.createSegment({ user_id: 1, name: 'Seg-P5', property_id: 5 });
  await crmRepository.createSegment({ user_id: 1, name: 'Seg-P9', property_id: 9 });
}

describe('C1 — crmRepository listings strict property_id', () => {
  beforeEach(async () => {
    await seedTenants();
  });

  it('listProfiles property_id=5 não devolve 9 nem perfil sem property_id', async () => {
    const rows = await crmRepository.listProfiles({ property_id: 5 }, 1, 50);
    expect(rows.data.map((p) => p.first_name)).toEqual(['P5']);
  });

  it('searchProfiles respeita property_id e não trata null como global', async () => {
    const rows = await crmRepository.searchProfiles('Guest', 20, 5);
    expect(rows.map((p) => p.first_name)).toEqual(['P5']);
  });

  it('listCampaigns e listSegments isolam o tenant', async () => {
    const campaigns = await crmRepository.listCampaigns({ property_id: 5 }, 1, 50);
    expect(campaigns.data.map((c) => c.name)).toEqual(['Camp-P5']);
    const segments = await crmRepository.listSegments(0, 5);
    expect(segments.map((s) => s.name)).toEqual(['Seg-P5']);
  });
});

jest.mock('../../../../server/middleware/auth.middleware', () => ({
  authenticateJwt: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    (req as { user: { id: number; role: string } }).user = { id: 1, role: 'admin' };
    next();
  },
  requireRole: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

jest.mock('../../../../server/modules/membership/crm.guard', () => ({
  requireCrmManager: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const crmRouter = require('../../../../server/modules/crm/routes').default
  ?? require('../../../../server/modules/crm/routes');

function buildCrmApp(propertyId?: number) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (propertyId != null) (req as { propertyId?: number }).propertyId = propertyId;
    next();
  });
  app.use('/api/crm', crmRouter);
  return app;
}

describe('C1 — CRM HTTP tenant bind', () => {
  beforeEach(async () => {
    await seedTenants();
  });

  it('GET /guests sem propertyId → 403 PROPERTY_CONTEXT_REQUIRED', async () => {
    const res = await request(buildCrmApp()).get('/api/crm/guests');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
  });

  it('GET /guests com property 5 ignora query property_id=9', async () => {
    const res = await request(buildCrmApp(5)).get('/api/crm/guests?property_id=9&limit=50');
    expect(res.status).toBe(200);
    const names = (res.body.data.data as Array<{ first_name: string }>).map((p) => p.first_name);
    expect(names).toEqual(['P5']);
    expect(names).not.toContain('P9');
    expect(names).not.toContain('NULL');
  });

  it('GET /guests/search com property 5 não devolve outro tenant', async () => {
    const res = await request(buildCrmApp(5)).get('/api/crm/guests/search?q=Guest&property_id=9');
    expect(res.status).toBe(200);
    const names = (res.body.data as Array<{ first_name: string }>).map((p) => p.first_name);
    expect(names).toEqual(['P5']);
  });

  it('GET /guests/:id de outro tenant devolve 404', async () => {
    const listed = await crmRepository.listProfiles({ property_id: 9 }, 1, 10);
    const foreignId = listed.data[0]?.id;
    expect(foreignId).toBeDefined();
    const res = await request(buildCrmApp(5)).get(`/api/crm/guests/${foreignId}`);
    expect(res.status).toBe(404);
  });

  it('GET /campaigns e /segments com property 5 ignoram query de outro tenant', async () => {
    const campaigns = await request(buildCrmApp(5)).get('/api/crm/campaigns?property_id=9&limit=50');
    expect(campaigns.status).toBe(200);
    const campaignNames = (campaigns.body.data.data as Array<{ name: string }>).map((c) => c.name);
    expect(campaignNames).toEqual(['Camp-P5']);

    const segments = await request(buildCrmApp(5)).get('/api/crm/segments?property_id=9');
    expect(segments.status).toBe(200);
    const segmentNames = (segments.body.data as Array<{ name: string }>).map((s) => s.name);
    expect(segmentNames).toEqual(['Seg-P5']);
  });
});

describe('C1 — static contract', () => {
  it('profileMatches não usa property_id || 0', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    expect(src).toMatch(/matchesPropertyId/);
    expect(src).not.toMatch(/profile\.property_id \|\| 0/);
  });

  it('router CRM exige contexto e não injeta query.property_id', () => {
    const src = readFileSync(ROUTES_SRC, 'utf8');
    expect(src).toMatch(/\bC1\b/);
    expect(src).toMatch(/PROPERTY_CONTEXT_REQUIRED/);
    expect(src).not.toMatch(/property_id \|\| String\(propertyId\)/);
    expect(src).not.toMatch(/req\.query.*property_id\s*=/);
  });
});
