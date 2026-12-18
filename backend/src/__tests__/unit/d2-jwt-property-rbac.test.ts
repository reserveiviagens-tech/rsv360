/**
 * D2 — JWT authenticates identity; property_users.role authorizes.
 * Platform JWT admin|manager must not replace or block property-scoped RBAC.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import express from 'express';
import request from 'supertest';

const { signJwt } = require('../../api/v1/auth/jwt-verify');

const getUserAccess = jest.fn();
const get = jest.fn();
const update = jest.fn();
const listMyProperties = jest.fn();

jest.mock('../../../../server/modules/multi-property/services', () => ({
  propertyService: {
    getUserAccess: (...args: unknown[]) => getUserAccess(...args),
    validateUserAccess: jest.fn(),
    get: (...args: unknown[]) => get(...args),
    update: (...args: unknown[]) => update(...args),
    delete: jest.fn(),
    getStats: jest.fn(),
    listUsers: jest.fn(),
    addUser: jest.fn(),
    updateUserRole: jest.fn(),
    removeUser: jest.fn(),
    create: jest.fn(),
    listMyProperties: (...args: unknown[]) => listMyProperties(...args),
    getConsolidated: jest.fn(),
  },
}));

import multiPropertyRouter from '../../../../server/modules/multi-property/routes';

const INDEX_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/routes/index.ts',
);

const secret = process.env.JWT_SECRET as string;

function bearer(role: string, userId = 42) {
  const token = signJwt(
    { userId, email: 'staff@test.local', name: 'Staff', role, enterpriseId: 'ent_1' },
    secret,
    900,
  );
  return `Bearer ${token}`;
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/properties', multiPropertyRouter);
  return app;
}

describe('D2 — /api/properties JWT × property role', () => {
  const app = buildApp();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('health continua público', async () => {
    const res = await request(app).get('/api/properties/health');
    expect(res.status).toBe(200);
  });

  it('sem JWT → 401', async () => {
    const res = await request(app).get('/api/properties');
    expect(res.status).toBe(401);
  });

  it('JWT user + property owner consegue PUT (papel da property, não do JWT)', async () => {
    getUserAccess.mockResolvedValue({ role: 'owner', is_active: true });
    update.mockResolvedValue({ id: 5, name: 'X' });
    const res = await request(app)
      .put('/api/properties/5')
      .set('Authorization', bearer('user', 42))
      .send({ name: 'X' });
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalled();
  });

  it('JWT admin sem membership → 403 (JWT não substitui property_users)', async () => {
    getUserAccess.mockResolvedValue(null);
    const res = await request(app)
      .get('/api/properties/5')
      .set('Authorization', bearer('admin', 9));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
    expect(get).not.toHaveBeenCalled();
  });

  it('JWT manager + property staff → 403 PROPERTY_ROLE_DENIED (JWT não eleva)', async () => {
    getUserAccess.mockResolvedValue({ role: 'staff', is_active: true });
    const res = await request(app)
      .put('/api/properties/5')
      .set('Authorization', bearer('manager', 7))
      .send({ name: 'X' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ROLE_DENIED');
    expect(update).not.toHaveBeenCalled();
  });
});

describe('D2 — static contract', () => {
  it('router autentica JWT e não exige admin|manager de plataforma', () => {
    const src = readFileSync(INDEX_SRC, 'utf8');
    expect(src).toMatch(/\bD2\b/);
    expect(src).toMatch(/authenticateJwt/);
    expect(src).not.toMatch(/requireRole\('admin', 'manager'\)/);
  });
});
