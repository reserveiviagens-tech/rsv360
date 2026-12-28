/**
 * REV-P06-A-05 — commit_unknown vs rollback paths (mocked client).
 */
const mockClient: {
  released: boolean;
  query?: jest.Mock;
  release?: jest.Mock;
} = {
  released: false,
};

const mockPool = {
  connect: async () => mockClient,
};

jest.mock('../../api/v1/auth/refresh-token.service', () => ({
  getPool: () => mockPool,
}));

jest.mock('../../api/v1/auth/password-audit', () => ({
  insertPasswordAuditTx: jest.fn(),
}));

const {
  withUserPasswordTransaction,
  isUserActiveForPasswordOps,
} = require('../../api/v1/auth/password-transaction.service');

describe('password-transaction commit_unknown', () => {
  beforeEach(() => {
    mockClient.released = false;
    mockClient.query = jest.fn(async (sql: string) => {
      if (sql === 'COMMIT') {
        const err = new Error('connection lost on commit') as Error & { code?: string };
        err.code = 'ECONNRESET';
        throw err;
      }
      if (sql === 'ROLLBACK') {
        return { rows: [] };
      }
      if (sql.includes('information_schema.columns')) {
        return { rows: [{ column_name: 'auth_epoch' }, { column_name: 'password_changed_at' }] };
      }
      return { rows: [] };
    });
    mockClient.release = jest.fn(() => {
      mockClient.released = true;
    });
  });

  it('maps COMMIT failure to commit_unknown without claiming rollback success', async () => {
    await expect(
      withUserPasswordTransaction(42, async () => {
        /* empty tx body */
      }),
    ).rejects.toMatchObject({ code: 'COMMIT_UNKNOWN' });
    expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('rolls back on generic COMMIT failure that is not outcome-unknown', async () => {
    mockClient.query = jest.fn(async (sql: string) => {
      if (sql === 'COMMIT') {
        throw new Error('syntax error at COMMIT');
      }
      if (sql === 'ROLLBACK') return { rows: [] };
      if (sql.includes('information_schema.columns')) {
        return { rows: [{ column_name: 'auth_epoch' }, { column_name: 'password_changed_at' }] };
      }
      return { rows: [] };
    });
    await expect(
      withUserPasswordTransaction(42, async () => {
        /* empty */
      }),
    ).rejects.toThrow('syntax error at COMMIT');
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('rolls back when failure occurs before COMMIT', async () => {
    await expect(
      withUserPasswordTransaction(42, async () => {
        throw new Error('before commit');
      }),
    ).rejects.toThrow('before commit');
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mockClient.query).not.toHaveBeenCalledWith('COMMIT');
  });
});

describe('isUserActiveForPasswordOps fail-closed', () => {
  it('denies when status and is_active are both absent', () => {
    expect(isUserActiveForPasswordOps({ id: 1 })).toBe(false);
  });

  it('denies inactive combinations', () => {
    expect(isUserActiveForPasswordOps({ status: 'active', is_active: false })).toBe(false);
    expect(isUserActiveForPasswordOps({ status: 'disabled', is_active: true })).toBe(false);
  });

  it('allows explicit active user', () => {
    expect(isUserActiveForPasswordOps({ status: 'active', is_active: true })).toBe(true);
    expect(isUserActiveForPasswordOps({ is_active: true })).toBe(true);
  });
});