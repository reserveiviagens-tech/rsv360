#!/usr/bin/env node
/**
 * PG5 I2 — apply tenancy fixtures + optional T-ADM membership links (4W-b).
 * Requires: migrations through 0070 applied.
 * No passwords in repo; user rows must exist before membership link.
 */
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import {
  safeDbIdForLog,
  sanitizeEnterpriseFixtureForLog,
  sanitizePropertyFixtureForLog,
  sanitizeUserRoleForLog,
} from './pg5-tenancy-staging-seed-log-sanitize.cjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

const FIXTURE_SQL = resolve(__dirname, '../drizzle/seeds/pg5-tenancy-fixtures-staging.sql');

function requireConfirm() {
  if (process.env.PG5_STAGING_SEED_CONFIRM !== 'true') {
    throw new Error(
      'Defina PG5_STAGING_SEED_CONFIRM=true para executar o seed PG5 tenancy (I2).',
    );
  }
}

function requireDatabaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('DATABASE_URL é obrigatório.');
  }
  return url;
}

async function runFixtureSql(client) {
  const sql = readFileSync(FIXTURE_SQL, 'utf8');
  await client.query(sql);
}

async function resolveFixtureIds(client) {
  const ent = await client.query(
    `SELECT id, metadata->>'pg5_fixture' AS fixture
     FROM enterprises
     WHERE metadata->>'pg5_fixture' IN ('ENT-A', 'ENT-B')`,
  );
  const prop = await client.query(
    `SELECT id, enterprise_id, metadata->>'pg5_fixture' AS fixture
     FROM properties
     WHERE metadata->>'pg5_fixture' IN ('PROP-A1', 'PROP-B1')`,
  );

  const enterprises = Object.fromEntries(ent.rows.map((r) => [r.fixture, Number(r.id)]));
  const properties = Object.fromEntries(prop.rows.map((r) => [r.fixture, Number(r.id)]));

  return { enterprises, properties };
}

async function lookupUserIdByEmail(client, email) {
  if (!email?.trim()) return null;
  const normalized = email.trim().toLowerCase();
  const res = await client.query('SELECT id, role FROM users WHERE lower(email) = $1 LIMIT 1', [
    normalized,
  ]);
  if (!res.rows.length) return null;
  return { id: Number(res.rows[0].id), role: String(res.rows[0].role || '') };
}

async function upsertEnterpriseMembership(client, userId, enterpriseId, enterpriseRole) {
  await client.query(
    `INSERT INTO enterprise_users (user_id, enterprise_id, role, status)
     VALUES ($1, $2, $3, 'active')
     ON CONFLICT (user_id, enterprise_id)
     DO UPDATE SET
       role = EXCLUDED.role,
       status = 'active',
       revoked_at = NULL,
       updated_at = NOW()`,
    [userId, enterpriseId, enterpriseRole],
  );
}

async function upsertPropertyUser(client, userId, propertyId, role = 'admin') {
  await client.query(
    `INSERT INTO property_users (property_id, user_id, role, is_active)
     VALUES ($1, $2, $3, true)
     ON CONFLICT (property_id, user_id)
     DO UPDATE SET
       role = EXCLUDED.role,
       is_active = true,
       revoked_at = NULL,
       updated_at = NOW()`,
    [propertyId, userId, role],
  );
}

const T_ADM_BINDINGS = [
  {
    label: 'T-ADM-A',
    emailEnv: 'PG5_T_ADM_A_EMAIL',
    enterpriseFixture: 'ENT-A',
    propertyFixture: 'PROP-A1',
    expectedUserRole: 'manager',
    enterpriseRole: 'admin',
  },
  {
    label: 'T-ADM-B',
    emailEnv: 'PG5_T_ADM_B_EMAIL',
    enterpriseFixture: 'ENT-B',
    propertyFixture: 'PROP-B1',
    expectedUserRole: 'manager',
    enterpriseRole: 'admin',
  },
];

async function linkTAdmMemberships(client, fixtures) {
  for (const binding of T_ADM_BINDINGS) {
    const email = process.env[binding.emailEnv];
    if (!email?.trim()) {
      console.warn(`[pg5-tenancy-seed] ${binding.label}: ${binding.emailEnv} não definido — skip membership`);
      continue;
    }

    const user = await lookupUserIdByEmail(client, email);
    if (!user) {
      console.warn(`[pg5-tenancy-seed] ${binding.label}: usuário não encontrado — crie o user antes do link`);
      continue;
    }

    if (user.role !== binding.expectedUserRole) {
      console.warn('[pg5-tenancy-seed] users_role_mismatch', {
        binding: binding.label,
        expectedRole: binding.expectedUserRole,
        foundRole: sanitizeUserRoleForLog(user.role),
      });
    }

    const enterpriseId = fixtures.enterprises[binding.enterpriseFixture];
    const propertyId = fixtures.properties[binding.propertyFixture];
    if (!enterpriseId || !propertyId) {
      throw new Error(`[pg5-tenancy-seed] fixture enterprise/property ausente para ${binding.label}`);
    }

    await upsertEnterpriseMembership(client, user.id, enterpriseId, binding.enterpriseRole);
    await upsertPropertyUser(client, user.id, propertyId, 'admin');

    console.log('[pg5-tenancy-seed] t_adm_linked', {
      binding: binding.label,
      user_id: safeDbIdForLog(user.id),
      enterprise_id: safeDbIdForLog(enterpriseId),
      property_id: safeDbIdForLog(propertyId),
    });
  }
}

async function printInventory(client) {
  const inv = await client.query(
    `SELECT e.id, e.metadata->>'pg5_fixture' AS ent_fixture,
            p.id AS property_id, p.metadata->>'pg5_fixture' AS prop_fixture
     FROM enterprises e
     LEFT JOIN properties p ON p.enterprise_id = e.id
       AND p.metadata->>'pg5_fixture' LIKE 'PROP-%'
     WHERE e.metadata->>'pg5_fixture' IN ('ENT-A', 'ENT-B')
     ORDER BY e.id, p.id`,
  );
  console.log('[pg5-tenancy-seed] inventory_fixture_id_only');
  for (const row of inv.rows) {
    const entFixture = sanitizeEnterpriseFixtureForLog(row.ent_fixture);
    if (!entFixture) {
      console.warn('[pg5-tenancy-seed] inventory_row_skipped', { reason: 'invalid_ent_fixture' });
      continue;
    }
    const enterpriseId = safeDbIdForLog(row.id);
    const propFixture = sanitizePropertyFixtureForLog(row.prop_fixture);
    const propertyId = propFixture ? safeDbIdForLog(row.property_id) : null;
    console.log('[pg5-tenancy-seed] inventory_row', {
      ent_fixture: entFixture,
      enterprise_id: enterpriseId,
      prop_fixture: propFixture ?? 'none',
      property_id: propertyId ?? 'none',
    });
  }
}

async function main() {
  requireConfirm();
  const connectionString = requireDatabaseUrl();
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await runFixtureSql(client);
    const fixtures = await resolveFixtureIds(client);
    await linkTAdmMemberships(client, fixtures);
    await printInventory(client);
    console.log('[pg5-tenancy-seed] concluído');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[pg5-tenancy-seed] falha:', err.message);
  process.exit(1);
});