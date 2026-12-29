// Disposable backend process for the administrative session integration test.
const http = require('http');
const path = require('path');
const { createRequire } = require('module');

const root = path.resolve(__dirname, '../../../..');
const nativeRequire = createRequire(path.join(root, 'backend', 'package.json'));
const auth = (name) => nativeRequire(path.join(root, 'backend', 'src', 'api', 'v1', 'auth', name));

const url = new URL(process.env.DATABASE_URL || 'http://invalid');
if (url.hostname !== '127.0.0.1' || url.pathname !== '/session_test' || ['5432', '5433'].includes(url.port)) {
  throw new Error('Integration backend requires the disposable test database');
}

const login = auth('login.service');
const twoFactor = auth('two-factor.service');
const password = auth('change-password.service');
const crypto = auth('two-factor-crypto');
const otp = nativeRequire('otplib');

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    let result;
    if (req.url === '/test/totp') {
      const secret = body.secret || otp.generateSecret();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        secret,
        encrypted: crypto.encryptSecret(secret),
        code: otp.generateSync({ secret }),
      }));
      return;
    } else if (req.url === '/api/v1/auth/login') {
      if (body.testDirectLogin) process.env.AUTH_MFA_ENFORCE = 'false';
      try {
        result = await login.loginWithDatabase(String(body.email), String(body.password));
      } finally {
        process.env.AUTH_MFA_ENFORCE = 'true';
      }
    } else if (req.url === '/api/v1/auth/2fa/verify') {
      result = await twoFactor.verifyTwoFactorLogin(body);
    } else if (req.url === '/api/v1/auth/change-password') {
      result = await password.changePasswordWithTotp(body);
    } else {
      res.writeHead(404).end();
      return;
    }
    const status = result?.error ? Number(result.status || 400) : 200;
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(result?.error ? { success: false, ...result } : { success: true, data: result }));
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'test error' }));
  }
});

server.listen(0, '127.0.0.1', () => {
  process.send({ port: server.address().port });
});
process.on('disconnect', () => process.exit(0));
