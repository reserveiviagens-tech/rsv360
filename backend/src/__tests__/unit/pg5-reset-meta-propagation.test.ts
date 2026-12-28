const mockResetWithToken = jest.fn();

jest.mock('../../api/v1/auth/password-reset.service', () => ({
  resetPasswordWithToken: (...args: unknown[]) => mockResetWithToken(...args),
  isDbPasswordResetEnabled: () => true,
}));

jest.mock('../../api/v1/auth/rate-limit.service', () => ({
  enforceResetPasswordRateLimit: async () => ({ allowed: true }),
  getClientIp: () => '203.0.113.50',
  rateLimitDeniedStatus: () => 429,
  rateLimitDeniedBody: () => ({}),
}));

describe('reset-password HTTP meta propagation', () => {
  beforeEach(() => {
    mockResetWithToken.mockReset();
    mockResetWithToken.mockResolvedValue({ message: 'ok' });
  });

  it('passes ipAddress and surface to resetPasswordWithToken', async () => {
    const express = require('express');
    const request = require('supertest');
    const { authRouter } = require('../../api/v1/auth/routes');
    const app = express();
    app.use(express.json());
    app.use('/api/v1/auth', authRouter);

    await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: 't', password: 'long-enough-password', password_confirmation: 'long-enough-password' });

    expect(mockResetWithToken).toHaveBeenCalledWith(
      expect.objectContaining({ token: 't' }),
      expect.objectContaining({
        ipAddress: '203.0.113.50',
        surface: 'auth-v1-reset-password',
      }),
    );
  });
});