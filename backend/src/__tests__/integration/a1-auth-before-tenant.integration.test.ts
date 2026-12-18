/**
 * Aditivo A1 — JWT before tenant resolution (integration, isolated).
 *
 * WHAT IS REAL: optionalJwt, authenticateJwt, createTenantMiddleware, jwt-verify sign/verify.
 * WHAT IS SUBSTITUTED: PropertyRepository (in-memory fake); DPoP enforced via jest.spy.
 * No DATABASE_URL / MULTI_PROPERTY_USE_DB — no DDL, no production DB.
 */
import express from 'express';
import request from 'supertest';

import { createTenantMiddleware } from '../../../../server/modules/multi-property/middleware/tenant.middleware';

const dpopService = require('../../api/v1/auth/dpop.service');
const { signJwt } = require('../../api/v1/auth/jwt-verify');
const { optionalJwt, authenticateJwt } = require('../../../../server/middleware/auth.middleware');

const AUTHORIZED_USER = 42;
const OTHER_USER = 7;
const ALLOWED_PROPERTY = 5;

type FakeRepo = {
  validateUserAccess(propertyId: number, userId: number): Promise<boolean>;
  getDefaultPropertyForUser(userId: number): Promise<number>;
};

function buildRepo(): FakeRepo {
  return {
    async validateUserAccess(propertyId, userId) {
      return userId === AUTHORIZED_USER && propertyId === ALLOWED_PROPERTY;
    },
    async getDefaultPropertyForUser(userId) {
      return userId === AUTHORIZED_USER ? ALLOWED_PROPERTY : (null as unknown as number);
    },
  };
}

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || typeof secret !== 'string') {
    throw new Error('JWT_SECRET required for A1 integration tests');
  }
  return secret;
}

function bearer(userId: number, extras: Record<string, unknown> = {}): string {
  const token = signJwt(
    {
      userId,
      email: 'a1@test.local',
      name: 'A1',
      role: 'admin',
      enterpriseId: 'ent_1',
      ...extras,
    },
    jwtSecret(),
    900,
  );
  return `Bearer ${token}`;
}

function buildA1ChainApp() {
  const app = express();
  app.use(express.json());

  // Same order as backend/app.js Aditivo A1: optionalJwt → tenant → (route auth).
  app.use(optionalJwt);
  app.use(createTenantMiddleware(buildRepo() as never));

  app.get('/public', (_req, res) => {
    res.status(200).json({ ok: true, public: true });
  });

  app.get('/probe', authenticateJwt, (req, res) => {
    res.status(200).json({
      propertyId: (req as { propertyId?: number }).propertyId ?? null,
      userId: req.user?.id ?? null,
    });
  });

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
  });

  return app;
}

describe('Aditivo A1 — auth before tenant', () => {
  let enforceSpy: jest.SpyInstance;

  beforeEach(() => {
    enforceSpy = jest.spyOn(dpopService, 'enforceDpopIfEnabled').mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    enforceSpy.mockRestore();
    delete process.env.AUTH_DPOP_ENABLED;
  });

  it('JWT válido + propriedade autorizada → 200', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', bearer(AUTHORIZED_USER))
      .set('x-property-id', String(ALLOWED_PROPERTY));
    expect(res.status).toBe(200);
    expect(res.body.propertyId).toBe(ALLOWED_PROPERTY);
    expect(res.body.userId).toBe(AUTHORIZED_USER);
  });

  it('JWT válido + propriedade não autorizada → 403', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', bearer(AUTHORIZED_USER))
      .set('x-property-id', '99');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('Sem JWT + x-user-id + propriedade → 401', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('x-user-id', String(AUTHORIZED_USER))
      .set('x-property-id', String(ALLOWED_PROPERTY));
    // Tenant rejects unauthenticated property claim; protected route would also 401.
    expect(res.status).toBe(401);
  });

  it('JWT user A + x-user-id user B → decisão baseada em A (403 se A sem ACL)', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', bearer(OTHER_USER))
      .set('x-user-id', String(AUTHORIZED_USER))
      .set('x-property-id', String(ALLOWED_PROPERTY));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('JWT user A autorizado ignora x-user-id de B → 200 com identidade A', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', bearer(AUTHORIZED_USER))
      .set('x-user-id', String(OTHER_USER))
      .set('x-property-id', String(ALLOWED_PROPERTY));
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(AUTHORIZED_USER);
    expect(res.body.propertyId).toBe(ALLOWED_PROPERTY);
  });

  it('JWT válido + DPoP habilitado → enforceDpopIfEnabled uma vez (optional + authenticate)', async () => {
    process.env.AUTH_DPOP_ENABLED = 'true';
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', bearer(AUTHORIZED_USER, { cnf: { jkt: 'test-jkt' } }))
      .set('x-property-id', String(ALLOWED_PROPERTY));
    expect(res.status).toBe(200);
    expect(enforceSpy).toHaveBeenCalledTimes(1);
  });

  it('JWT invalidado em rota protegida → 401', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', 'Bearer not-a-valid-jwt')
      .set('x-property-id', String(ALLOWED_PROPERTY));
    expect(res.status).toBe(401);
  });

  it('Sem token em rota pública → comportamento público preservado', async () => {
    const res = await request(buildA1ChainApp()).get('/public');
    expect(res.status).toBe(200);
    expect(res.body.public).toBe(true);
  });

  it('JWT validado + autenticação posterior não repete DPoP', async () => {
    process.env.AUTH_DPOP_ENABLED = 'true';
    const app = express();
    app.use(express.json());
    app.use(optionalJwt);
    app.get(
      '/double',
      authenticateJwt,
      authenticateJwt,
      (req, res) => {
        res.status(200).json({ userId: req.user?.id });
      },
    );

    const res = await request(app)
      .get('/double')
      .set('Authorization', bearer(AUTHORIZED_USER, { cnf: { jkt: 'test-jkt' } }));
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(AUTHORIZED_USER);
    expect(enforceSpy).toHaveBeenCalledTimes(1);
  });

  it('Ausência de propriedade padrão → nenhum tenant artificial', async () => {
    const res = await request(buildA1ChainApp())
      .get('/probe')
      .set('Authorization', bearer(OTHER_USER));
    expect(res.status).toBe(200);
    expect(res.body.propertyId).toBeNull();
    expect(res.body.userId).toBe(OTHER_USER);
  });
});

describe('Aditivo A1 — boot fail-closed (app.js static contract)', () => {
  it('app.js não atribui propertyId = 1 no fallback de init Multi-property', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../../../app.js'), 'utf8');
    expect(src).toMatch(/optionalJwt/);
    expect(src).toMatch(/fail-closed/);
    expect(src).not.toMatch(/req\.propertyId\s*=\s*1/);
  });

  it('app.js monta optionalJwt antes de tenantMiddleware', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../../../app.js'), 'utf8');
    const optionalIdx = src.indexOf("app.use('/api', optionalJwt)");
    const tenantIdx = src.indexOf("app.use('/api', tenantMiddleware)");
    expect(optionalIdx).toBeGreaterThan(-1);
    expect(tenantIdx).toBeGreaterThan(-1);
    expect(optionalIdx).toBeLessThan(tenantIdx);
  });
});
