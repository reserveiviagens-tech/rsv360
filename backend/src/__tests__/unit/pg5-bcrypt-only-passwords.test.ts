import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const mockQuery = jest.fn();

jest.mock('../../api/v1/auth/refresh-token.service', () => ({
  queryDatabase: (...args: unknown[]) => mockQuery(...args),
  isDbRefreshEnabled: () => true,
  revokeAllUserTokens: jest.fn(),
}));

jest.mock('../../api/v1/auth/two-factor.service', () => ({
  verifyEnabledTotp: async () => ({ ok: true }),
}));

const login = require('../../api/v1/auth/login.service');
const change = require('../../api/v1/auth/change-password.service');

describe('bcrypt-only password verification', () => {
  const password = 'synthetic-password';
  const legacy = crypto.createHash('sha256').update(password).digest('hex');

  beforeEach(() => {
    mockQuery.mockReset();
  });

  function mockUser(storedPassword: string) {
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SELECT')) {
        return [{ id: 42, email: 'user@example.test', role: 'user', password: storedPassword }];
      }
      return [];
    });
  }

  function changePassword(currentPassword: string) {
    return change.changePasswordWithTotp({
      email: 'user@example.test',
      current_password: currentPassword,
      new_password: 'new-synthetic-password',
      totp_code: '123456',
    });
  }

  it('accepts a correct bcrypt password', async () => {
    const hash = await bcrypt.hash(password, 4);
    await expect(login.comparePassword(password, hash)).resolves.toBe(true);
  });

  it('rejects an incorrect bcrypt password', async () => {
    const hash = await bcrypt.hash(password, 4);
    await expect(login.comparePassword('wrong-password', hash)).resolves.toBe(false);
  });

  it.each([null, ''])('rejects a missing stored password: %p', async (hash) => {
    await expect(login.comparePassword(password, hash)).resolves.toBe(false);
  });

  it('rejects a legacy SHA-256 password at login', async () => {
    await expect(login.comparePassword(password, legacy)).resolves.toBe(false);
  });

  it('rejects a legacy SHA-256 password when changing password', async () => {
    mockUser(legacy);
    const result = await changePassword(password);

    expect(result.status).toBe(401);
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).startsWith('UPDATE'))).toBe(false);
  });

  it('allows changing a correct bcrypt password', async () => {
    mockUser(await bcrypt.hash(password, 4));
    const result = await changePassword(password);

    expect(result.error).toBeUndefined();
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).startsWith('UPDATE users'))).toBe(true);
  });
});
