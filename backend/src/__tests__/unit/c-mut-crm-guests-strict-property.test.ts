/**
 * C-mut-crm-guests — guest ID operations must stay on the authenticated property_id.
 * Null property_id is not global. Property 5 cannot read or alter property 9.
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

const GUEST_ROUTES_SRC = join(__dirname, '../../../../server/modules/crm/routes/guest-profiles.routes.ts');
const SERVICE_SRC = join(__dirname, '../../../../server/modules/crm/services/guest-profile.service.ts');
const REPO_SRC = join(__dirname, '../../../../server/modules/crm/db/crm.repository.ts');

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

async function seedGuests() {
  await crmRepository.resetMemory();
  const p5 = await crmRepository.createProfile({
    first_name: 'P5',
    last_name: 'Guest',
    property_id: 5,
    total_stays: 2,
    last_stay_date: new Date().toISOString(),
  });
  const p5b = await crmRepository.createProfile({
    first_name: 'P5B',
    last_name: 'Guest',
    property_id: 5,
    total_stays: 1,
  });
  const p9 = await crmRepository.createProfile({
    first_name: 'P9',
    last_name: 'Guest',
    property_id: 9,
    total_stays: 4,
    last_stay_date: new Date().toISOString(),
  });
  const unbound = await crmRepository.createProfile({
    first_name: 'NULL',
    last_name: 'Guest',
    total_stays: 3,
  });
  return { p5, p5b, p9, unbound };
}

async function inspectOwned(id: number, propertyId: number) {
  return crmRepository.getProfile(id, propertyId);
}

async function inspectAny(id: number) {
  const listed = await crmRepository.listProfiles({}, 1, 9999);
  return listed.data.find((profile) => profile.id === id) ?? null;
}

describe('C-mut-crm-guests — HTTP tenant bind', () => {
  beforeEach(async () => {
    await seedGuests();
  });

  it('PUT/DELETE/timeline/lifecycle sem propertyId → 403 PROPERTY_CONTEXT_REQUIRED', async () => {
    const { p5 } = await seedGuests();
    const app = buildCrmApp();
    const put = await request(app).put(`/api/crm/guests/${p5.id}`).send({ first_name: 'X' });
    const del = await request(app).delete(`/api/crm/guests/${p5.id}`);
    const timeline = await request(app).get(`/api/crm/guests/${p5.id}/timeline`);
    const lifecycle = await request(app).post(`/api/crm/guests/${p5.id}/lifecycle`);
    for (const res of [put, del, timeline, lifecycle]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
    }
  });

  it('property 5 não lê timeline nem altera hóspede da property 9', async () => {
    const { p9 } = await seedGuests();
    const app = buildCrmApp(5);

    const timeline = await request(app).get(`/api/crm/guests/${p9.id}/timeline`);
    expect(timeline.status).toBe(404);

    const put = await request(app).put(`/api/crm/guests/${p9.id}`).send({ first_name: 'HACKED', property_id: 9 });
    expect(put.status).toBe(404);

    const vip = await request(app).put(`/api/crm/guests/${p9.id}/vip`).send({ is_vip: true });
    expect(vip.status).toBe(404);

    const blacklist = await request(app).put(`/api/crm/guests/${p9.id}/blacklist`).send({ is_blacklisted: true });
    expect(blacklist.status).toBe(404);

    const lifecycle = await request(app).post(`/api/crm/guests/${p9.id}/lifecycle`);
    expect(lifecycle.status).toBe(404);

    const del = await request(app).delete(`/api/crm/guests/${p9.id}`);
    expect(del.status).toBe(404);

    const still = await inspectOwned(p9.id, 9);
    expect(still?.first_name).toBe('P9');
    expect(still?.property_id).toBe(9);
    expect(still?.is_vip).toBe(false);
    expect(still?.is_blacklisted).toBe(false);
    expect(still?.merged_into_id).toBeUndefined();
  });

  it('property 5 não mescla perfil da property 9 e não altera nenhum dos dois', async () => {
    const { p5, p9 } = await seedGuests();
    const res = await request(buildCrmApp(5)).post('/api/crm/guests/merge').send({ keepId: p5.id, mergeId: p9.id });
    expect(res.status).toBe(404);
    const keep = await inspectOwned(p5.id, 5);
    const foreign = await inspectOwned(p9.id, 9);
    expect(keep?.total_stays).toBe(2);
    expect(foreign?.merged_into_id).toBeUndefined();
    expect(foreign?.is_blacklisted).toBe(false);
  });

  it('refresh da property 5 não recalcula lifecycle da property 9 nem perfil sem property_id', async () => {
    const { p9, unbound } = await seedGuests();
    const beforeForeign = (await inspectOwned(p9.id, 9))?.lifecycle_stage;
    const beforeNull = (await inspectAny(unbound.id))?.lifecycle_stage;

    const res = await request(buildCrmApp(5)).post('/api/crm/guests/lifecycle/refresh');
    expect(res.status).toBe(200);

    const foreign = await inspectOwned(p9.id, 9);
    const nullRow = await inspectAny(unbound.id);
    expect(foreign?.lifecycle_stage).toBe(beforeForeign);
    expect(nullRow?.lifecycle_stage).toBe(beforeNull);
  });

  it('perfil sem property_id não é global para PUT da property 5', async () => {
    const { unbound } = await seedGuests();
    const res = await request(buildCrmApp(5)).put(`/api/crm/guests/${unbound.id}`).send({ first_name: 'HACKED' });
    expect(res.status).toBe(404);
    const still = await inspectAny(unbound.id);
    expect(still?.first_name).toBe('NULL');
  });

  it('DELETE de ID inexistente no tenant 5 devolve 404', async () => {
    const res = await request(buildCrmApp(5)).delete('/api/crm/guests/999999');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('Perfil não encontrado');
  });

  it('PUT da property 5 no próprio hóspede ignora property_id 9 do payload', async () => {
    const { p5 } = await seedGuests();
    const res = await request(buildCrmApp(5))
      .put(`/api/crm/guests/${p5.id}`)
      .send({ first_name: 'P5-OK', property_id: 9 });
    expect(res.status).toBe(200);
    expect(res.body.data.first_name).toBe('P5-OK');
    expect(res.body.data.property_id).toBe(5);
    const still = await inspectOwned(p5.id, 5);
    expect(still?.property_id).toBe(5);
    expect(still?.first_name).toBe('P5-OK');
  });

  it('operações legítimas da property 5 continuam no próprio tenant', async () => {
    const { p5, p5b } = await seedGuests();
    const app = buildCrmApp(5);

    const timeline = await request(app).get(`/api/crm/guests/${p5.id}/timeline`);
    expect(timeline.status).toBe(200);
    expect(Array.isArray(timeline.body.data)).toBe(true);

    const vip = await request(app).put(`/api/crm/guests/${p5.id}/vip`).send({ is_vip: true });
    expect(vip.status).toBe(200);
    expect(vip.body.data.is_vip).toBe(true);

    const merge = await request(app).post('/api/crm/guests/merge').send({ keepId: p5.id, mergeId: p5b.id });
    expect(merge.status).toBe(200);
    expect(merge.body.data.id).toBe(p5.id);

    const del = await request(app).delete(`/api/crm/guests/${p5b.id}`);
    expect(del.status).toBe(200);
    expect(del.body.deleted).toBe(true);
  });
});

describe('C-mut-crm-guests — repository fail-closed', () => {
  it('update/delete/merge/timeline/lifecycle com property 5 não tocam property 9', async () => {
    const { p5, p9 } = await seedGuests();

    const updated = await crmRepository.updateProfile(p9.id, { first_name: 'HACKED', property_id: 5 }, 5);
    expect(updated).toBeNull();

    const deleted = await crmRepository.deleteProfile(p9.id, 5);
    expect(deleted).toBe(false);

    const merged = await crmRepository.mergeProfiles(p5.id, p9.id, 5);
    expect(merged).toBeNull();

    const timeline = await crmRepository.getGuestTimeline(p9.id, 5);
    expect(timeline).toBeNull();

    const stage = await crmRepository.updateLifecycleStage(p9.id, 5);
    expect(stage).toBeNull();

    const still = await inspectOwned(p9.id, 9);
    expect(still?.first_name).toBe('P9');
    expect(still?.property_id).toBe(9);
    expect(still?.merged_into_id).toBeUndefined();
  });

  it('getProfile exige propertyId e não devolve outro tenant nem perfil sem property_id', async () => {
    const { p5, p9, unbound } = await seedGuests();
    expect(await crmRepository.getProfile(p5.id, 5)).toMatchObject({ first_name: 'P5', property_id: 5 });
    expect(await crmRepository.getProfile(p9.id, 5)).toBeNull();
    expect(await crmRepository.getProfile(unbound.id, 5)).toBeNull();
  });

  it('updateProfile da property 5 descarta property_id e id do payload', async () => {
    const { p5 } = await seedGuests();
    const updated = await crmRepository.updateProfile(
      p5.id,
      { first_name: 'SAFE', property_id: 9, id: 999 },
      5,
    );
    expect(updated?.first_name).toBe('SAFE');
    expect(updated?.id).toBe(p5.id);
    expect(updated?.property_id).toBe(5);
  });
});

describe('C-mut-crm-guests — static contract', () => {
  it('rotas de hóspede passam tenantPropertyId nas operações por ID', () => {
    const src = readFileSync(GUEST_ROUTES_SRC, 'utf8');
    expect(src).toMatch(/mergeProfiles\([^)]*tenantPropertyId/);
    expect(src).toMatch(/refreshAllLifecycles\([^)]*tenantPropertyId/);
    expect(src).toMatch(/getTimeline\([^)]*tenantPropertyId/);
    expect(src).toMatch(/get\([^)]*tenantPropertyId/);
    expect(src).toMatch(/update\([^)]*tenantPropertyId/);
    expect(src).toMatch(/delete\([^)]*tenantPropertyId/);
    expect(src).toMatch(/updateLifecycle\([^)]*tenantPropertyId/);
  });

  it('service e repository de hóspede exigem propertyId', () => {
    const service = readFileSync(SERVICE_SRC, 'utf8');
    expect(service).toMatch(/getProfile\([^)]*propertyId/);
    expect(service).toMatch(/updateProfile\([^)]*propertyId/);
    expect(service).toMatch(/deleteProfile\([^)]*propertyId/);
    expect(service).toMatch(/mergeProfiles\([^)]*propertyId/);
    expect(service).toMatch(/listProfiles\(\{\s*property_id:\s*propertyId/);

    const repo = readFileSync(REPO_SRC, 'utf8');
    expect(repo).toMatch(/async getProfile\(id: number, propertyId: number\)/);
    expect(repo).not.toMatch(/async getProfile\(id: number, propertyId\?: number\)/);
    expect(repo).not.toMatch(/if \(propertyId === undefined\)/);
    expect(repo).toMatch(/private ownedGuestProfile[\s\S]*matchesPropertyId/);
    expect(repo.slice(repo.indexOf('async getProfile'), repo.indexOf('async updateProfile'))).toMatch(/ownedGuestProfile/);
    expect(repo.slice(repo.indexOf('async updateProfile'), repo.indexOf('async deleteProfile'))).toMatch(/ownedGuestProfile/);
    expect(repo.slice(repo.indexOf('async deleteProfile'), repo.indexOf('private profileMatches'))).toMatch(/ownedGuestProfile/);
    expect(repo.slice(repo.indexOf('async mergeProfiles'), repo.indexOf('async getGuestTimeline'))).toMatch(/ownedGuestProfile/);
    expect(repo.slice(repo.indexOf('async getGuestTimeline'), repo.indexOf('async updateLifecycleStage'))).toMatch(/ownedGuestProfile/);
    expect(repo.slice(repo.indexOf('async updateLifecycleStage'), repo.indexOf('async getProfilesBySegment'))).toMatch(/ownedGuestProfile/);
  });
});
