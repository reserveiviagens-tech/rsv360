import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'drizzle',
  '0070_tenancy_membership.sql',
);

describe('0070_tenancy_membership.sql', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('defines versioned enterprise_users and property_users', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS "enterprise_users"/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS "property_users"/);
  });

  it('rejects PG3-P04 orphan enterprise_users shape', () => {
    expect(sql).toContain('decided_by');
    expect(sql).toContain('revoked_at');
    expect(sql).toMatch(/PG3-P04/);
  });

  it('adds properties enterprise FK when missing', () => {
    expect(sql).toContain('properties_enterprise_id_fkey');
  });
});