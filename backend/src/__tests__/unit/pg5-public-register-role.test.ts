const mockQueryDatabase = jest.fn();

jest.mock('../../api/v1/auth/refresh-token.service', () => ({
  queryDatabase: (...args: unknown[]) => mockQueryDatabase(...args),
  isDbRefreshEnabled: () => true,
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn(async () => 'synthetic-password-hash'),
}));

const { registerWithDatabase } = require('../../api/v1/auth/register.service');

describe('public registration role', () => {
  beforeEach(() => {
    mockQueryDatabase.mockReset();
    mockQueryDatabase.mockImplementation(async (sql: string, params: unknown[]) => {
      if (sql.includes('INSERT INTO users')) {
        return [{ id: 42, name: params[0], email: params[1], role: params[3], is_active: true }];
      }
      return [];
    });
  });

  it.each([undefined, 'user', 'manager', 'admin', 'anfitriao'])(
    'creates a regular user when the requested role is %s',
    async (role) => {
      const result = await registerWithDatabase({
        name: 'Test User',
        email: 'new-user@example.test',
        password: 'synthetic-password',
        ...(role === undefined ? {} : { role }),
      });

      const insert = mockQueryDatabase.mock.calls.find(([sql]) =>
        String(sql).includes('INSERT INTO users'),
      );
      expect(insert?.[1][3]).toBe('user');
      expect(result.user.role).toBe('user');
    },
  );

  it('rejects an incomplete registration without writing', async () => {
    const result = await registerWithDatabase({ email: 'new-user@example.test' });
    expect(result.status).toBe(400);
    expect(mockQueryDatabase).not.toHaveBeenCalled();
  });
});
