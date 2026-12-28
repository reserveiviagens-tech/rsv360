import bcrypt from 'bcryptjs';

const mockQuery = jest.fn();
const mockChangeTx = jest.fn();

jest.mock('../../api/v1/auth/refresh-token.service', () => ({
  queryDatabase: (...args: unknown[]) => mockQuery(...args),
  isDbRefreshEnabled: () => true,
}));

jest.mock('../../api/v1/auth/password-transaction.service', () => ({
  changePasswordInTransaction: (...args: unknown[]) => mockChangeTx(...args),
}));

jest.mock('../../api/v1/auth/two-factor.service', () => ({
  verifyEnabledTotp: async () => ({ ok: true }),
}));

const change = require('../../api/v1/auth/change-password.service');

describe('password change identity binding', () => {
  let hash: string;

  beforeAll(async () => {
    hash = await bcrypt.hash('synthetic-current', 4);
  });

  beforeEach(() => {
    mockChangeTx.mockReset();
    mockChangeTx.mockResolvedValue({ ok: true });
    mockQuery.mockReset();
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SELECT')) {
        return [{ id: 42, email: 'person@example.test', role: 'admin', password_hash: hash }];
      }
      return [];
    });
  });

  function run(extra: Record<string, unknown> = {}) {
    return change.changePasswordWithTotp({
      email: 'person@example.test',
      current_password: 'synthetic-current',
      new_password: 'synthetic-new-password',
      totp_code: '123456',
      ...extra,
    });
  }

  it('delegates to the password transaction with expected user binding', async () => {
    const result = await run({ expected_user_id: 42 });
    expect(result.error).toBeUndefined();
    expect(mockChangeTx).toHaveBeenCalledTimes(1);
    const [params] = mockChangeTx.mock.calls[0];
    expect(params.userId).toBe(42);
    expect(params.expectedBoundEmail).toBe('person@example.test');
    expect(params.verifiedHash).toBe(hash);
  });

  it.each([1, 0, null, '', '42', 'admin', 1.5])('denies mismatched or invalid id %p', async (id) => {
    const result = await run({ expected_user_id: id });
    expect(result.status).toBe(401);
    expect(mockChangeTx).not.toHaveBeenCalled();
  });

  it('returns service error when the transaction rejects credentials', async () => {
    mockChangeTx.mockResolvedValue({
      ok: false,
      status: 401,
      error: 'invalid_credentials',
      message: 'Credenciais inválidas',
    });
    const result = await run({ expected_user_id: 42 });
    expect(result.status).toBe(401);
  });

  it('preserves callers that omit expected_user_id', async () => {
    const result = await run();
    expect(result.error).toBeUndefined();
    const [params] = mockChangeTx.mock.calls[0];
    expect(params.expectedBoundEmail).toBeUndefined();
  });
});