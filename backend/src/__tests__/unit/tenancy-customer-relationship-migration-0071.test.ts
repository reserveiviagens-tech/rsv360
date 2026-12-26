import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'drizzle',
  '0071_customer_tenant_relationships.sql',
);

describe('0071_customer_tenant_relationships.sql', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('defines customer_tenant_relationships with property + enterprise FKs', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS "customer_tenant_relationships"/);
    expect(sql).toContain('customer_tenant_relationships_property_id_fkey');
    expect(sql).toContain('customer_tenant_relationships_enterprise_id_fkey');
    expect(sql).toContain('customer_tenant_relationships_customer_id_fkey');
  });

  it('enforces enterprise coherence with property via trigger', () => {
    expect(sql).toContain('sync_customer_tenant_relationship_enterprise');
    expect(sql).toContain('trg_customer_tenant_relationship_enterprise');
  });
});