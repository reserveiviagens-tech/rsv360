/**
 * PG5 PR #686 — RL-SETUP-06: rate limit precedes MFA setup side effects.
 */
import request from 'supertest';
import express from 'express';

jest.mock('../../api/v1/auth/two-factor.service', () => ({
  isTwoFactorDbEnabled: jest.fn(() => true),
  setupTwoFactor: jest.fn(),
  checkEnrollmentAccess: jest.fn(async () => ({ user: { id: 1 } })),
  verifyTwoFactorSetup: jest.fn(),
  verifyTwoFactorLogin: jest.fn(),
  hashToken: jest.fn((t: string) => t),
  disableTwoFactor: jest.fn(),
  regenerateBackupCodes: jest.fn(),
  isTwoFactorEnabled: jest.fn(),
  createLoginChallenge: jest.fn(),
  getEnrollmentVerifyCompletion: jest.fn(),
  promoteSessionAfterEnrollmentVerify: jest.fn(),
}));

import { authRouter } from '../../api/v1/auth/routes';

describe('PG5 PR-2 evidence — RL-SETUP-06 route order', () => {
  const originalDb = process.env.DATABASE_URL;
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDb;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  it('blocked rate limit prevents setupTwoFactor and checkEnrollmentAccess', async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_SECRET = 'pg5-pr2-route-order-secret';

    const rateLimit = require('../../api/v1/auth/rate-limit.service');
    const twoFactor = require('../../api/v1/auth/two-factor.service');
    const { signJwt } = require('../../api/v1/auth/jwt-verify');

    jest.spyOn(rateLimit, 'checkRateLimit').mockResolvedValue({ allowed: true, remainingAttempts: 4 });
    jest.spyOn(rateLimit, 'enforceTwoFactorSetupRateLimit').mockResolvedValue({
      allowed: false,
      remainingAttempts: 0,
    });

    const token = signJwt(
      { userId: 42, role: 'admin', email: 'e@example.test', purpose: 'mfa_enrollment' },
      process.env.JWT_SECRET,
      3600
    );

    const app = express();
    app.use(express.json());
    app.use('/api/v1/auth', authRouter);

    const response = await request(app)
      .post('/api/v1/auth/2fa/setup')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(429);
    expect(twoFactor.setupTwoFactor).not.toHaveBeenCalled();
    expect(twoFactor.checkEnrollmentAccess).not.toHaveBeenCalled();
  });
});