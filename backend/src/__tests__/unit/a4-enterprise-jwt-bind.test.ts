/**
 * A4 — X-Enterprise-Id / query / path bind to JWT claim only.
 *
 * WHAT IS REAL: enterpriseContextMiddleware.
 * WHAT IS SUBSTITUTED: req.user injected (optionalJwt already ran in app.js).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { enterpriseContextMiddleware } from '../../middleware/enterprise-context';

const MW_SRC = join(__dirname, '../../middleware/enterprise-context.js');
const TENANT_SRC = join(__dirname, '../../api/v1/tenant/routes.js');

function buildApp(user?: { id: number; enterpriseId?: string | number }) {
  const app = express();
  app.use((req, _res, next) => {
    if (user) (req as { user?: typeof user }).user = user;
    next();
  });
  app.use(enterpriseContextMiddleware);
  app.get('/probe', (req, res) => {
    res.json({ enterpriseId: (req as { enterpriseId?: string }).enterpriseId ?? null });
  });
  app.get('/e/:enterpriseId/probe', (req, res) => {
    res.json({ enterpriseId: (req as { enterpriseId?: string }).enterpriseId ?? null });
  });
  return app;
}

describe('A4 — enterprise JWT bind', () => {
  it('JWT claim sem header → req.enterpriseId = claim', async () => {
    const res = await request(buildApp({ id: 7, enterpriseId: 'ent_42' })).get('/probe');
    expect(res.status).toBe(200);
    expect(res.body.enterpriseId).toBe('ent_42');
  });

  it('header === claim → 200', async () => {
    const res = await request(buildApp({ id: 7, enterpriseId: 'ent_42' }))
      .get('/probe')
      .set('X-Enterprise-Id', 'ent_42');
    expect(res.status).toBe(200);
    expect(res.body.enterpriseId).toBe('ent_42');
  });

  it('header != claim → 403 ENTERPRISE_MISMATCH', async () => {
    const res = await request(buildApp({ id: 7, enterpriseId: 'ent_42' }))
      .get('/probe')
      .set('X-Enterprise-Id', 'ent_1');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ENTERPRISE_MISMATCH');
  });

  it('query != claim → 403', async () => {
    const res = await request(buildApp({ id: 7, enterpriseId: 'ent_42' })).get(
      '/probe?enterpriseId=ent_1',
    );
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ENTERPRISE_MISMATCH');
  });

  it('header sem identidade → 401', async () => {
    const res = await request(buildApp()).get('/probe').set('X-Enterprise-Id', 'ent_42');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('JWT sem claim + header → 403 ENTERPRISE_CLAIM_MISSING', async () => {
    const res = await request(buildApp({ id: 7 }))
      .get('/probe')
      .set('X-Enterprise-Id', 'ent_42');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ENTERPRISE_CLAIM_MISSING');
  });

  it('claim numérico legado 42 normaliza para ent_42', async () => {
    const res = await request(buildApp({ id: 7, enterpriseId: 42 })).get('/probe');
    expect(res.status).toBe(200);
    expect(res.body.enterpriseId).toBe('ent_42');
  });

  it('sem JWT e sem requested → enterpriseId ausente (nunca ent_1)', async () => {
    const res = await request(buildApp()).get('/probe');
    expect(res.status).toBe(200);
    expect(res.body.enterpriseId).toBeNull();
  });
});

describe('A4 — static no default ent_1', () => {
  it('middleware e tenant route não fabricam ent_1', () => {
    const mw = readFileSync(MW_SRC, 'utf8');
    const tenant = readFileSync(TENANT_SRC, 'utf8');
    expect(mw).toMatch(/\bA4\b/);
    expect(mw).not.toMatch(/\|\|\s*['"]ent_1['"]/);
    expect(mw).not.toMatch(/req\.enterpriseId\s*=\s*['"]ent_1['"]/);
    expect(tenant).not.toMatch(/\|\|\s*['"]ent_1['"]/);
  });
});
