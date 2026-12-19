/**
 * optionalJwt is mounted on /api before /api/portal.
 * Bearer portal_<token> must not be treated as a staff JWT.
 */
import request from 'supertest';
import express from 'express';
import { portalAuthMiddleware } from '../../../../server/modules/guest-portal/middleware/portal-auth.middleware';
import { initPublicLimiter } from '../../../../server/middleware/public-limiter';

jest.mock('../../../../server/modules/guest-portal/services/token.service', () => ({
  tokenService: {
    validateToken: jest.fn(),
    inspectToken: jest.fn(),
  },
}));

jest.mock('../../../../server/modules/guest-portal/services/audit.service', () => ({
  guestPortalAuditService: {
    recordAuthEvent: jest.fn().mockResolvedValue(null),
  },
}));

const { optionalJwt, authenticateJwt } = require('../../../../server/middleware/auth.middleware');
const { tokenService } = require('../../../../server/modules/guest-portal/services/token.service');

describe('portal Bearer vs optionalJwt', () => {
  beforeAll(async () => {
    await initPublicLimiter();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', optionalJwt);
    app.use('/api/portal', portalAuthMiddleware);
    app.get('/api/portal/booking', (_req, res) => {
      res.json({ ok: true });
    });
    app.get('/api/staff', authenticateJwt, (_req, res) => {
      res.json({ ok: true });
    });
    return app;
  }

  it('aceita Authorization Bearer portal_<token> depois do optionalJwt', async () => {
    tokenService.validateToken.mockResolvedValue({
      token: { id: 1 },
      booking: { id: 42 },
      guest: { id: 7 },
    });

    const response = await request(buildApp())
      .get('/api/portal/booking')
      .set('Authorization', 'Bearer portal_opaque-token');

    expect(response.status).toBe(200);
    expect(tokenService.validateToken).toHaveBeenCalledWith('opaque-token');
  });

  it('continua recusando JWT staff inválido no optionalJwt', async () => {
    const response = await request(buildApp())
      .get('/api/portal/booking')
      .set('Authorization', 'Bearer not-a-valid-jwt');

    expect(response.status).toBe(401);
    expect(tokenService.validateToken).not.toHaveBeenCalled();
  });

  it('authenticateJwt recusa token portal_ em rota staff', async () => {
    const response = await request(buildApp())
      .get('/api/staff')
      .set('Authorization', 'Bearer portal_opaque-token');

    expect(response.status).toBe(401);
  });
});
