// Disposable backend process for MFA enrollment integration tests.
const path = require('path');
const { createRequire } = require('module');

const root = path.resolve(__dirname, '../../../..');
const nativeRequire = createRequire(path.join(root, 'backend', 'package.json'));
const auth = (name) => nativeRequire(path.join(root, 'backend', 'src', 'api', 'v1', 'auth', name));

const url = new URL(process.env.DATABASE_URL || 'http://invalid');
if (url.hostname !== '127.0.0.1' || url.pathname !== '/mfa_test' || ['5432', '5433'].includes(url.port)) {
  throw new Error('Integration backend requires the disposable test database');
}

const testUserId = Number(process.env.PG5_TEST_USER_ID || 42);
const testEmail = String(process.env.PG5_TEST_EMAIL || 'person@example.test').toLowerCase();

const express = nativeRequire('express');
const fs = require('fs');
const app = express();
app.use(express.json());

app.post('/test/control', async (req, res) => {
  try {
    const { action } = req.body;
    let result;
    if (action === 'login') {
      result = await auth('login.service').loginWithDatabase(req.body.email, 'synthetic-password', {
        enrollmentCompletion: req.body.enrollment_completion,
      });
    } else if (action === 'sign') {
      result = { token: auth('jwt-verify').signJwt(req.body.claims, process.env.JWT_SECRET, req.body.expires) };
    } else if (action === 'totp') {
      result = { code: nativeRequire('otplib').generateSync({ secret: req.body.secret }) };
    } else if (action === 'probe-log') {
      console.info('PG5_HARNESS_PROBE_STDOUT_MARKER');
      console.error('PG5_HARNESS_PROBE_STDERR_MARKER');
      result = { success: true };
    } else if (action === 'reset') {
      const uid = Number(req.body.user_id ?? testUserId);
      result = await auth('two-factor.service').adminResetTwoFactor(uid, {});
    } else if (action === 'password-reset') {
      result = await auth('password-reset.service').resetPasswordWithToken({
        token: req.body.token,
        password: 'synthetic-new-password',
      });
    } else if (action === 'login-with-password-change') {
      const login = auth('login.service');
      const original = login.comparePassword;
      login.comparePassword = async (...args) => {
        const valid = await original(...args);
        const { queryDatabase } = auth('refresh-token.service');
        await queryDatabase('UPDATE users SET password_hash = $1 WHERE id = $2', [
          'synthetic-changed-hash',
          testUserId,
        ]);
        return valid;
      };
      try {
        result = await login.loginWithDatabase(testEmail, 'synthetic-password', {});
      } finally {
        login.comparePassword = original;
      }
    } else if (action === 'limits') {
      const file = path.join(root, 'backend', 'src', 'api', 'v1', 'auth', 'mfa-enrollment-limit.js');
      if (fs.existsSync(file)) auth('mfa-enrollment-limit').clearEnrollmentLimitsForTests();
      result = { success: true };
    } else if (action === 'clear-rate-limits') {
      const { queryDatabase } = auth('refresh-token.service');
      await queryDatabase('DELETE FROM auth_rate_limits');
      result = { success: true };
    } else {
      res.status(404).end();
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'test error' });
  }
});

app.use('/api/v1/auth', auth('routes').authRouter);
const { authenticateJwt } = nativeRequire(path.join(root, 'server', 'middleware', 'auth.middleware.ts'));
app.get('/protected', authenticateJwt, (_req, res) => res.json({ success: true }));

const server = app.listen(0, '127.0.0.1', () => {
  process.send({ port: server.address().port });
});
process.on('disconnect', () => {
  server.close();
  process.exit(0);
});
