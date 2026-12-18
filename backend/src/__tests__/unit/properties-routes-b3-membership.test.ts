/**
 * B3 — property membership + property-scoped role on /api/properties routes.
 *
 * WHAT IS REAL: properties.routes handlers + schemas.
 * WHAT IS SUBSTITUTED: propertyService (jest mock). No DB / DDL.
 */
import express from 'express';
import request from 'supertest';

const getUserAccess = jest.fn();
const get = jest.fn();
const update = jest.fn();
const deleteFn = jest.fn();
const getStats = jest.fn();
const listUsers = jest.fn();
const addUser = jest.fn();
const updateUserRole = jest.fn();
const removeUser = jest.fn();
const create = jest.fn();
const listMyProperties = jest.fn();
const getConsolidated = jest.fn();

jest.mock('../../../../server/modules/multi-property/services', () => ({
  propertyService: {
    getUserAccess: (...args: unknown[]) => getUserAccess(...args),
    validateUserAccess: jest.fn(),
    get: (...args: unknown[]) => get(...args),
    update: (...args: unknown[]) => update(...args),
    delete: (...args: unknown[]) => deleteFn(...args),
    getStats: (...args: unknown[]) => getStats(...args),
    listUsers: (...args: unknown[]) => listUsers(...args),
    addUser: (...args: unknown[]) => addUser(...args),
    updateUserRole: (...args: unknown[]) => updateUserRole(...args),
    removeUser: (...args: unknown[]) => removeUser(...args),
    create: (...args: unknown[]) => create(...args),
    listMyProperties: (...args: unknown[]) => listMyProperties(...args),
    getConsolidated: (...args: unknown[]) => getConsolidated(...args),
  },
}));

import propertiesRoutes from '../../../../server/modules/multi-property/routes/properties.routes';

function buildApp(user?: { id: number; role?: string }) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (user) (req as { user?: { id: number; role?: string } }).user = user;
    next();
  });
  app.use(propertiesRoutes);
  return app;
}

describe('B3 properties routes — membership + property role', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('POST /switch sem membership → 403 PROPERTY_ACCESS_DENIED', async () => {
    getUserAccess.mockResolvedValue(null);
    const res = await request(buildApp({ id: 42 }))
      .post('/switch')
      .send({ propertyId: 5 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('POST /switch com membership → 200 e devolve role da property', async () => {
    getUserAccess.mockResolvedValue({ user_id: 42, property_id: 5, role: 'manager', is_active: true });
    const res = await request(buildApp({ id: 42 }))
      .post('/switch')
      .send({ propertyId: 5 });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ userId: 42, propertyId: 5, role: 'manager' });
    expect(getUserAccess).toHaveBeenCalledWith(5, 42);
  });

  it('GET /:id sem membership → 403 (IDOR bloqueado)', async () => {
    getUserAccess.mockResolvedValue(null);
    const res = await request(buildApp({ id: 7 })).get('/99');
    expect(res.status).toBe(403);
    expect(get).not.toHaveBeenCalled();
  });

  it('GET /:id com membership → 200', async () => {
    getUserAccess.mockResolvedValue({ role: 'staff', is_active: true });
    get.mockResolvedValue({ id: 5, name: 'Hotel' });
    const res = await request(buildApp({ id: 7 })).get('/5');
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(5);
    expect(res.body.role).toBe('staff');
  });

  it('PUT /:id com role staff → 403 PROPERTY_ROLE_DENIED', async () => {
    getUserAccess.mockResolvedValue({ role: 'staff', is_active: true });
    const res = await request(buildApp({ id: 7 })).put('/5').send({ name: 'X' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ROLE_DENIED');
    expect(update).not.toHaveBeenCalled();
  });

  it('PUT /:id com role owner → permite update', async () => {
    getUserAccess.mockResolvedValue({ role: 'owner', is_active: true });
    update.mockResolvedValue({ id: 5, name: 'X' });
    const res = await request(buildApp({ id: 7 })).put('/5').send({ name: 'X' });
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalled();
  });

  it('POST /:id/users com role manager (property) → 403 ROLE_DENIED', async () => {
    getUserAccess.mockResolvedValue({ role: 'manager', is_active: true });
    const res = await request(buildApp({ id: 7 }))
      .post('/5/users')
      .send({ userId: 9, role: 'staff' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ROLE_DENIED');
    expect(addUser).not.toHaveBeenCalled();
  });

  it('POST /:id/users com role admin (property) → 201', async () => {
    getUserAccess.mockResolvedValue({ role: 'admin', is_active: true });
    addUser.mockResolvedValue({ user_id: 9, role: 'staff' });
    const res = await request(buildApp({ id: 7 }))
      .post('/5/users')
      .send({ userId: 9, role: 'staff' });
    expect(res.status).toBe(201);
    expect(addUser).toHaveBeenCalledWith(5, 9, 'staff');
  });

  it('sem JWT user → 401 em /switch', async () => {
    const res = await request(buildApp()).post('/switch').send({ propertyId: 1 });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });
});
