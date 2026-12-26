import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'drizzle',
  '0072_rls_phase2_prep.sql',
);

describe('0072_rls_phase2_prep.sql', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on tenancy membership and customer relationship tables', () => {
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('enterprise_users');
    expect(sql).toContain('property_users');
    expect(sql).toContain('customer_tenant_relationships');
  });

  it('creates phase-2a permissive policies', () => {
    expect(sql).toContain('rls_phase2a_enterprise_users_app');
    expect(sql).toContain('rls_phase2a_property_users_app');
    expect(sql).toContain('rls_phase2a_customer_tenant_relationships_app');
  });
});