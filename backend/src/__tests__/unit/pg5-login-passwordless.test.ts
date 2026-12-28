type User = {
  id: number;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  password: string | null;
  password_hash?: string | null;
};

type ResetToken = {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: Date;
  used_at: Date | null;
};

let mockUser: User;
let mockTokens: ResetToken[];
let mockResetUrl: string;

const mockQuery = jest.fn(async (sql: string, params: unknown[] = []) => {
  if (sql.startsWith('SELECT * FROM users')) return [{ ...mockUser }];
  if (sql.startsWith('SELECT id, email, name FROM users')) return [{ ...mockUser }];
  if (sql.startsWith('UPDATE users SET password_hash')) {
    throw new Error('column "password_hash" does not exist');
  }
  if (sql.startsWith('UPDATE users SET password =')) {
    mockUser.password = String(params[0]);
    return [];
  }
  if (sql.includes('INSERT INTO password_reset_tokens')) {
    mockTokens.push({
      id: mockTokens.length + 1,
      user_id: Number(params[0]),
      token_hash: String(params[1]),
      expires_at: new Date(String(params[2])),
      used_at: null,
    });
    return [];
  }
  if (sql.includes('FROM password_reset_tokens')) {
    return mockTokens.filter((t) => t.token_hash === params[0]);
  }
  if (sql.includes('UPDATE password_reset_tokens')) {
    for (const t of mockTokens) {
      if (sql.includes('WHERE user_id')) {
        if (t.user_id === params[0] && !t.used_at) t.used_at = new Date();
      } else if (t.id === params[0]) {
        t.used_at = new Date();
      }
    }
    return [];
  }
  return [];
});

const mockResetTx = jest.fn();

jest.mock('../../api/v1/auth/password-transaction.service', () => ({
  resetPasswordInTransaction: (...args: unknown[]) => mockResetTx(...args),
}));

jest.mock('../../api/v1/auth/refresh-token.service', () => ({
  queryDatabase: (sql: string, params?: unknown[]) => mockQuery(sql, params),
  isDbRefreshEnabled: () => true,
  createRefreshToken: async () => ({ refreshToken: 'synthetic-refresh' }),
  revokeAllUserTokens: jest.fn(async () => undefined),
  revokeUserMfaEnrollmentTokens: jest.fn(async () => undefined),
}));

jest.mock('../../api/v1/auth/password-reset-email.service', () => ({
  sendPasswordResetEmail: async ({ resetUrl }: { resetUrl: string }) => {
    mockResetUrl = resetUrl;
    return { sent: true };
  },
}));

jest.mock('../../api/v1/auth/two-factor.service', () => ({
  isTwoFactorEnabled: async () => false,
}));

jest.mock('bcryptjs', () => ({
  hash: async (password: string) => `$2-synthetic-${password}`,
  compare: async (password: string, hash: string) => hash === `$2-synthetic-${password}`,
}));

const login = require('../../api/v1/auth/login.service');
const reset = require('../../api/v1/auth/password-reset.service');
const oauth = require('../../api/v1/auth/oauth.service');

describe('login for accounts without a password', () => {
  const originalMfa = process.env.AUTH_MFA_ENFORCE;

  beforeEach(() => {
    process.env.AUTH_MFA_ENFORCE = 'false';
    mockResetTx.mockReset();
    mockResetTx.mockImplementation(async (params: { passwordHash: string }) => {
      mockUser.password_hash = params.passwordHash;
      mockUser.password = params.passwordHash;
      const row = mockTokens.find((t) => !t.used_at);
      if (row) row.used_at = new Date();
      return { ok: true };
    });
    mockUser = {
      id: 42,
      name: 'Test Customer',
      email: 'customer@example.test',
      role: 'customer',
      is_active: true,
      password: null,
    };
    mockTokens = [];
    mockResetUrl = '';
    mockQuery.mockClear();
  });

  afterAll(() => {
    if (originalMfa === undefined) delete process.env.AUTH_MFA_ENFORCE;
    else process.env.AUTH_MFA_ENFORCE = originalMfa;
  });

  it.each([null, ''])('rejects login without writing a password when stored value is %p', async (value) => {
    mockUser.password = value;
    const result = await login.loginWithDatabase(mockUser.email, 'synthetic-password');

    expect(result).toEqual({ error: 'invalid_credentials', status: 401 });
    expect(mockUser.password).toBe(value);
    expect(mockQuery.mock.calls.some(([sql]) => sql.startsWith('UPDATE users'))).toBe(false);
  });

  it('allows login with an existing correct password', async () => {
    mockUser.password = '$2-synthetic-existing-password';
    const result = await login.loginWithDatabase(mockUser.email, 'existing-password');
    expect(result.access_token).toEqual(expect.any(String));
  });

  it('rejects an incorrect existing password', async () => {
    mockUser.password = '$2-synthetic-existing-password';
    const result = await login.loginWithDatabase(mockUser.email, 'wrong-password');
    expect(result).toEqual({ error: 'invalid_credentials', status: 401 });
  });

  it('rejects disabled accounts', async () => {
    mockUser.is_active = false;
    const result = await login.loginWithDatabase(mockUser.email, 'synthetic-password');
    expect(result).toEqual({ error: 'account_disabled', status: 403 });
  });

  it('allows a passwordless account to set its first password through email recovery', async () => {
    await reset.requestPasswordReset(mockUser.email);
    const token = new URL(mockResetUrl).searchParams.get('token');
    expect(token).toBeTruthy();

    const changed = await reset.resetPasswordWithToken({
      token,
      password: 'first-synthetic-password',
    });
    expect(changed.error).toBeUndefined();

    const result = await login.loginWithDatabase(mockUser.email, 'first-synthetic-password');
    expect(result.access_token).toEqual(expect.any(String));

    mockResetTx.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: 'invalid_token',
      message: 'Token inválido ou expirado',
    });
    const reused = await reset.resetPasswordWithToken({
      token,
      password: 'another-synthetic-password',
    });
    expect(reused.error).toBe('invalid_token');
  });

  it('rejects an expired recovery token', async () => {
    await reset.requestPasswordReset(mockUser.email);
    const token = new URL(mockResetUrl).searchParams.get('token');
    mockTokens[0].expires_at = new Date(Date.now() - 1000);

    const result = await reset.resetPasswordWithToken({
      token,
      password: 'first-synthetic-password',
    });
    expect(result.error).toBe('invalid_token');
    expect(mockUser.password).toBeNull();
  });

  it('preserves OAuth login for an existing passwordless account', async () => {
    const result = await oauth.oauthLoginWithProfile({
      provider: 'google',
      provider_id: 'synthetic-provider-id',
      email: mockUser.email,
    });
    expect(result.access_token).toEqual(expect.any(String));
    expect(mockUser.password).toBeNull();
  });
});
