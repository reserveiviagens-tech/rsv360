/**
 * MF-D — getClientIp aligns with Express trust proxy (no direct XFF trust).
 */
import express from 'express';
import request from 'supertest';

const { getClientIp } = require('../../api/v1/auth/rate-limit.service');

describe('getClientIp direct contract (MF-D absent/invalid)', () => {
  it('MF-D05 — null req → unknown', () => {
    expect(getClientIp(null)).toBe('unknown');
  });

  it('MF-D06 — empty ip and missing socket address → unknown', () => {
    expect(getClientIp({ ip: '', socket: {} })).toBe('unknown');
    expect(getClientIp({ ip: '   ', socket: undefined })).toBe('unknown');
  });

  it('MF-D07 — non-IP req.ip falls back to socket or unknown', () => {
    expect(getClientIp({ ip: 'not-an-ip', socket: { remoteAddress: '203.0.113.9' } })).toBe(
      '203.0.113.9',
    );
    expect(getClientIp({ ip: 'client-forged-label', socket: {} })).toBe('unknown');
  });
});

describe('getClientIp trust proxy policy', () => {
  function appWithTrust(trust: boolean | number) {
    const app = express();
    app.set('trust proxy', trust);
    app.get('/ip', (req, res) => {
      res.json({ ip: getClientIp(req), expressIp: req.ip });
    });
    return app;
  }

  it('MF-D02 — forged XFF ignored when trust proxy is off', async () => {
    const app = appWithTrust(false);
    const res = await request(app).get('/ip').set('x-forwarded-for', '8.8.8.8');
    expect(res.body.ip).not.toBe('8.8.8.8');
    expect(res.body.ip).toBeTruthy();
  });

  it('MF-D01 — trusted proxy uses Express-derived client IP', async () => {
    const app = appWithTrust(1);
    const res = await request(app).get('/ip').set('x-forwarded-for', '203.0.113.55');
    expect(res.body.ip).toBe('203.0.113.55');
  });

  it('MF-D03 — multi-hop XFF follows Express trust-proxy client IP (not raw header)', async () => {
    const app = appWithTrust(1);
    const res = await request(app).get('/ip').set('x-forwarded-for', '203.0.113.1, 198.51.100.2');
    expect(res.body.ip).toBe(res.body.expressIp);
    // Express trust proxy(1): one trusted hop → client is the rightmost listed address, not an arbitrary XFF pick.
    expect(res.body.ip).toBe('198.51.100.2');
  });

  it('MF-D04 — direct route reset propagates audited IP via service meta contract', async () => {
    const mockReset = jest.fn().mockResolvedValue({ message: 'ok' });
    jest.resetModules();
    jest.doMock('../../api/v1/auth/password-reset.service', () => ({
      resetPasswordWithToken: mockReset,
      isDbPasswordResetEnabled: () => true,
    }));
    jest.doMock('../../api/v1/auth/rate-limit.service', () => {
      const actual = jest.requireActual('../../api/v1/auth/rate-limit.service');
      return {
        ...actual,
        enforceResetPasswordRateLimit: async () => ({ allowed: true }),
        rateLimitDeniedStatus: () => 429,
        rateLimitDeniedBody: () => ({}),
      };
    });
    const { authRouter } = require('../../api/v1/auth/routes');
    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.use('/api/v1/auth', authRouter);
    await request(app)
      .post('/api/v1/auth/reset-password')
      .set('x-forwarded-for', '203.0.113.88')
      .send({ token: 't', password: 'long-enough-password', password_confirmation: 'long-enough-password' });
    expect(mockReset).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ ipAddress: '203.0.113.88', surface: 'auth-v1-reset-password' }),
    );
  });
});