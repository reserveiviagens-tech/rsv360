import { readFileSync } from 'fs';
import { resolve } from 'path';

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