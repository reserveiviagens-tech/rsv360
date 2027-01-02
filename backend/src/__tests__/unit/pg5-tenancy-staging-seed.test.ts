import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const backendRequire = createRequire(resolve(__dirname, '../../../package.json'));
const {
  sanitizeEnterpriseFixtureForLog,
  sanitizePropertyFixtureForLog,
  sanitizeUserRoleForLog,
} = backendRequire('./scripts/pg5-tenancy-staging-seed-log-sanitize.cjs');

const sqlPath = resolve(
  __dirname,
  '../../../drizzle/seeds/pg5-tenancy-fixtures-staging.sql',
);

describe('PG5 I2 staging tenancy seed SQL', () => {
  const sql = readFileSync(sqlPath, 'utf8');

  it('defines ENT-A and ENT-B fixtures idempotently', () => {
    expect(sql).toContain("'ENT-A'");
    expect(sql).toContain("'ENT-B'");
    expect(sql).toContain("metadata->>'pg5_fixture' = 'ENT-A'");
    expect(sql).toContain("metadata->>'pg5_fixture' = 'ENT-B'");
  });

  it('defines PROP-A1 and PROP-B1 without user/password inserts', () => {
    expect(sql).toContain("'PROP-A1'");
    expect(sql).toContain("'PROP-B1'");
    expect(sql.toLowerCase()).not.toMatch(/insert\s+into\s+users\b/);
    expect(sql.toLowerCase()).not.toMatch(/\bpassword\s+varchar/);
  });
});

describe('PG5 I2 staging seed log sanitization', () => {
  it('allowlists known user roles for logs', () => {
    expect(sanitizeUserRoleForLog('manager')).toBe('manager');
    expect(sanitizeUserRoleForLog('ADMIN')).toBe('admin');
  });

  it('rejects newline and control characters in user.role', () => {
    expect(sanitizeUserRoleForLog('manager\ninjected')).toBe('invalid_control_chars');
    expect(sanitizeUserRoleForLog('admin\r\n')).toBe('invalid_control_chars');
    expect(sanitizeUserRoleForLog('role\u0000hidden')).toBe('invalid_control_chars');
  });

  it('rejects arbitrary roles outside allowlist', () => {
    expect(sanitizeUserRoleForLog('superroot')).toBe('unknown_role');
    expect(sanitizeUserRoleForLog('')).toBe('empty');
  });

  it('allowlists enterprise and property fixtures only', () => {
    expect(sanitizeEnterpriseFixtureForLog('ENT-A')).toBe('ENT-A');
    expect(sanitizeEnterpriseFixtureForLog('ENT-B')).toBe('ENT-B');
    expect(sanitizeEnterpriseFixtureForLog('ENT-C')).toBeNull();
    expect(sanitizeEnterpriseFixtureForLog('ENT-A\n')).toBeNull();

    expect(sanitizePropertyFixtureForLog('PROP-A1')).toBe('PROP-A1');
    expect(sanitizePropertyFixtureForLog('PROP-B1')).toBe('PROP-B1');
    expect(sanitizePropertyFixtureForLog('PROP-evil')).toBeNull();
    expect(sanitizePropertyFixtureForLog('PROP-A1\r')).toBeNull();
  });
});