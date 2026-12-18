/**
 * C4 — cloud stub must not treat any Bearer as admin.
 * Boot still 410s /api/cloud (Aruanda B1); remount must stay fail-closed.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import express from 'express';
import request from 'supertest';

import {
  authenticate,
  AuthenticatedRequest,
} from '../../../../server/modules/cloud/middleware/auth.middleware';

const { signJwt } = require('../../api/v1/auth/jwt-verify');

const AUTH_SRC = join(
  __dirname,
  '../../../../server/modules/cloud/middleware/auth.middleware.ts',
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
  app.get('/probe', authenticate, (req, res) => {
    const user = (req as unknown as AuthenticatedRequest).user;
    res.json({ id: user?.id, role: user?.role });
  });
  return app;
}

describe('C4 — cloud authenticate fail-closed', () => {
  const app = buildApp();

  it('sem Authorization → 401', async () => {
    const res = await request(app).get('/probe');
    expect(res.status).toBe(401);
  });

  it('Bearer que não é JWT → 401 e não vira admin mock', async () => {
    const res = await request(app).get('/probe').set('Authorization', 'Bearer not-a-jwt');
    expect(res.status).toBe(401);
    expect(res.body.id).toBeUndefined();
  });

  it('JWT de papel user → 403', async () => {
    const res = await request(app).get('/probe').set('Authorization', bearer('user', 7));
    expect(res.status).toBe(403);
  });

  it('JWT admin popula id real e nunca user-123', async () => {
    const res = await request(app).get('/probe').set('Authorization', bearer('admin', 42));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: '42', role: 'admin' });
    expect(res.body.id).not.toBe('user-123');
  });
});

describe('C4 — static contract', () => {
  it('não contém identidade mock', () => {
    const src = readFileSync(AUTH_SRC, 'utf8');
    expect(src).toMatch(/\bC4\b/);
    expect(src).not.toMatch(/user-123/);
    expect(src).not.toMatch(/Mock user/);
    expect(src).not.toMatch(/user@example\.com/);
  });
});
