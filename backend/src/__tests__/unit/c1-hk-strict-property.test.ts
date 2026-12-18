/**
 * C1 — housekeeping listings: strict property_id (null is not global).
 *
 * WHAT IS REAL: HousekeepingRepository memory path + HK router tenant bind.
 * WHAT IS SUBSTITUTED: authenticateJwt.
 * No production DDL. NODE_ENV=test keeps HK DB unavailable → memory.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { housekeepingRepository } from '../../../../server/modules/housekeeping/db/housekeeping.repository';

const REPO_SRC = join(__dirname, '../../../../server/modules/housekeeping/db/housekeeping.repository.ts');
const ROUTES_SRC = join(__dirname, '../../../../server/modules/housekeeping/routes/index.ts');

async function seedTenants() {
  await housekeepingRepository.resetMemory();
  await housekeepingRepository.createRoom({ id: 51, name: 'R-P5', property_id: 5, floor: 1 });
  await housekeepingRepository.createRoom({ id: 91, name: 'R-P9', property_id: 9, floor: 1 });
  await housekeepingRepository.createRoom({ id: 11, name: 'R-NULL', floor: 1 });
  await housekeepingRepository.createTask({ room_id: 51, task_type: 'checkout_clean', property_id: 5 });
  await housekeepingRepository.createTask({ room_id: 91, task_type: 'checkout_clean', property_id: 9 });
  await housekeepingRepository.createTask({ room_id: 11, task_type: 'checkout_clean' });
  await housekeepingRepository.createMaintenanceOrder({
    room_id: 51,
    title: 'M-P5',
    description: 'p5',
    property_id: 5,
  });
  await housekeepingRepository.createMaintenanceOrder({
    room_id: 91,
    title: 'M-P9',
    description: 'p9',
    property_id: 9,
  });
  await housekeepingRepository.createChecklist({
    name: 'C-P5',
    task_type: 'checkout_clean',
    items: [],
    property_id: 5,
  });
  await housekeepingRepository.createChecklist({
    name: 'C-P9',
    task_type: 'checkout_clean',
    items: [],
    property_id: 9,
  });
}

describe('C1 — housekeepingRepository listings strict property_id', () => {
  beforeEach(async () => {
    await seedTenants();
  });

  it('listRooms property_id=5 não devolve 9 nem quarto sem property_id', async () => {
    const rows = await housekeepingRepository.listRooms({ property_id: 5 });
    expect(rows.map((r) => r.name)).toEqual(['R-P5']);
  });

  it('listTasks e listMaintenanceOrders isolam o tenant', async () => {
    const tasks = await housekeepingRepository.listTasks({ property_id: 5 });
    expect(tasks.map((t) => t.property_id)).toEqual([5]);
    const orders = await housekeepingRepository.listMaintenanceOrders({ property_id: 5 });
    expect(orders.map((o) => o.title)).toEqual(['M-P5']);
  });

  it('listChecklists property_id=5 não trata null como global', async () => {
    await housekeepingRepository.createChecklist({
      name: 'C-NULL',
      task_type: 'checkout_clean',
      items: [],
    });
    const rows = await housekeepingRepository.listChecklists({ property_id: 5 });
    expect(rows.map((c) => c.name)).toEqual(['C-P5']);
  });
});

jest.mock('../../../../server/middleware/auth.middleware', () => ({
  authenticateJwt: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    (req as { user: { id: number; role: string } }).user = { id: 1, role: 'admin' };
    next();
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const hkRouter = require('../../../../server/modules/housekeeping/routes').default
  ?? require('../../../../server/modules/housekeeping/routes');

function buildHkApp(propertyId?: number) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (propertyId != null) (req as { propertyId?: number }).propertyId = propertyId;
    next();
  });
  app.use('/api/housekeeping', hkRouter);
  return app;
}

describe('C1 — housekeeping HTTP tenant bind', () => {
  beforeEach(async () => {
    await seedTenants();
  });

  it('GET /rooms sem propertyId → 403 PROPERTY_CONTEXT_REQUIRED', async () => {
    const res = await request(buildHkApp()).get('/api/housekeeping/rooms');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
  });

  it('GET /rooms com property 5 ignora query property_id=9', async () => {
    const res = await request(buildHkApp(5)).get('/api/housekeeping/rooms?property_id=9');
    expect(res.status).toBe(200);
    const names = (res.body as Array<{ name: string }>).map((r) => r.name);
    expect(names).toEqual(['R-P5']);
    expect(names).not.toContain('R-P9');
    expect(names).not.toContain('R-NULL');
  });

  it('GET /tasks com property 5 ignora query property_id=9', async () => {
    const res = await request(buildHkApp(5)).get('/api/housekeeping/tasks?property_id=9');
    expect(res.status).toBe(200);
    const ids = (res.body as Array<{ property_id: number }>).map((t) => t.property_id);
    expect(ids).toEqual([5]);
  });

  it('GET /maintenance com property 5 não devolve ordem de 9', async () => {
    const res = await request(buildHkApp(5)).get('/api/housekeeping/maintenance?property_id=9');
    expect(res.status).toBe(200);
    const titles = (res.body as Array<{ title: string }>).map((o) => o.title);
    expect(titles).toEqual(['M-P5']);
  });

  it('GET /rooms/:id de outro tenant devolve 404', async () => {
    const res = await request(buildHkApp(5)).get('/api/housekeeping/rooms/91');
    expect(res.status).toBe(404);
  });
});

describe('C1 — static contract', () => {
  it('listagens HK usam matchesPropertyId', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    expect(src).toMatch(/matchesPropertyId/);
    expect(src).toMatch(/listMaintenanceOrders/);
  });

  it('router HK exige contexto e não injeta query.property_id', () => {
    const src = readFileSync(ROUTES_SRC, 'utf8');
    expect(src).toMatch(/\bC1\b/);
    expect(src).toMatch(/PROPERTY_CONTEXT_REQUIRED/);
    expect(src).not.toMatch(/property_id \|\| String\(propertyId\)/);
    expect(src).not.toMatch(/req\.query.*property_id\s*=/);
  });
});
