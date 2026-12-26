/**
 * PG-5 read-only validation — pg5-validation-L.tsv / pg5-validation-S.tsv
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const REF_COMMIT = '1c7e61f5b3c5afc3edca6f18d840eea1f4cfd745';
const OUT_DIR = path.join(
  REPO_ROOT,
  'docs',
  'architecture',
  'rsv360-reservei-program',
  'evidence',
);

const REMOTE_PSQL =
  "docker compose -f /opt/rsv360-staging/docker-compose.staging.yml exec -T postgres psql -U rsv360_staging -d rsv360_staging_db -v ON_ERROR_STOP=0 -A -F '|' -f -";

const EXEC = {
  L: ['docker', 'exec', '-i', 'rsv360-postgres', 'psql', '-U', 'rsv360', '-d', 'rsv_360_ecosystem', '-v', 'ON_ERROR_STOP=0', '-A', '-F', '|', '-f', '-'],
  S: ['ssh', '-o', 'BatchMode=yes', 'rsv360-staging', REMOTE_PSQL],
};

const TABLE_LIST = [
  'customer_tenant_relationships',
  'property_users',
  'enterprise_users',
  'enterprises',
  'properties',
];

function escapeTsv(value) {
  return String(value ?? '')
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, ' ');
}

function runSql(execArgs, sql) {
  const result = spawnSync(execArgs[0], execArgs.slice(1), {
    input: sql,
    encoding: 'utf8',
    maxBuffer: 25 * 1024 * 1024,
  });
  return { stdout: result.stdout || '', stderr: result.stderr || '', status: result.status ?? 1 };
}

function parseRows(stdout) {
  const rows = [];
  const lines = stdout.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    if (lines[i].includes('section|object|key|value')) {
      const headers = lines[i].split('|');
      i += 1;
      while (i < lines.length) {
        const line = lines[i];
        if (!line || line.startsWith('(') || /^(BEGIN|COMMIT|ROLLBACK)\b/.test(line)) {
          if (line?.startsWith('(')) i += 1;
          else break;
          continue;
        }
        if (!line.includes('|')) break;
        const cols = line.split('|');
        const row = {};
        headers.forEach((h, idx) => {
          row[h] = cols[idx] ?? '';
        });
        rows.push(row);
        i += 1;
      }
    } else {
      i += 1;
    }
  }
  return rows;
}

function parseScalar(stdout) {
  const lines = stdout.split(/\r?\n/).map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] === 'value' && i + 1 < lines.length && !lines[i + 1].startsWith('(')) {
      return lines[i + 1];
    }
    if (lines[i].startsWith('value|')) {
      return lines[i].split('|').slice(1).join('|');
    }
  }
  const parsed = parseRows(stdout);
  return parsed[0]?.value ?? '';
}

function buildSql() {
  return `
BEGIN TRANSACTION READ ONLY;

SELECT 'META' AS section, '' AS object, 'pg_version' AS key, current_setting('server_version') AS value, '' AS note
UNION ALL
SELECT 'META','','transaction_read_only',current_setting('transaction_read_only'),'' AS note;

SELECT 'TABLE' AS section, t.table_name AS object, 'state' AS key,
       CASE WHEN to_regclass('public.' || quote_ident(t.table_name)) IS NULL THEN 'ABSENT' ELSE 'PRESENT' END AS value,
       '' AS note
FROM (VALUES ('enterprises'),('properties'),('users'),('customers'),
             ('enterprise_users'),('property_users'),
             ('customer_tenant_relationships')) AS t(table_name)
ORDER BY t.table_name;

SELECT 'TRACKING' AS section, '__drizzle_migrations' AS object, 'state' AS key,
  CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NULL THEN 'ABSENT' ELSE 'PRESENT' END AS value, '' AS note;

SELECT 'TRACKING_COLUMN' AS section, '__drizzle_migrations' AS object, column_name AS key, data_type AS value, '' AS note
FROM information_schema.columns
WHERE table_schema='drizzle' AND table_name='__drizzle_migrations'
ORDER BY ordinal_position;

SELECT 'DRIZZLE_TAG' AS section, expected.tag AS object, 'state' AS key,
  CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NULL THEN 'SKIPPED_TABLE_ABSENT'
       WHEN NOT EXISTS (
         SELECT 1 FROM information_schema.columns
         WHERE table_schema='drizzle' AND table_name='__drizzle_migrations' AND column_name='created_at'
       ) THEN 'INCONCLUSIVO'
       WHEN EXISTS (
         SELECT 1 FROM drizzle.__drizzle_migrations m WHERE m.created_at = expected.created_at_ms
       ) THEN 'RECORDED' ELSE 'NOT_RECORDED' END AS value, '' AS note
FROM (VALUES
 ('0070_tenancy_membership',1788578000000::bigint),
 ('0071_customer_tenant_relationships',1788579000000::bigint),
 ('0072_rls_phase2_prep',1788580000000::bigint)
) AS expected(tag,created_at_ms)
ORDER BY expected.created_at_ms;

SELECT 'DRIZZLE_COUNT' AS section, '__drizzle_migrations' AS object, 'count' AS key,
  CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NULL THEN 'SKIPPED_TABLE_ABSENT'
  ELSE (SELECT COUNT(*)::text FROM drizzle.__drizzle_migrations) END AS value, '' AS note;

COMMIT;
`;
}

function runScalar(execArgs, sql) {
  const wrapped = `BEGIN TRANSACTION READ ONLY;\n${sql}\nCOMMIT;`;
  const res = runSql(execArgs, wrapped);
  const value = parseScalar(res.stdout);
  return {
    value,
    stderr: res.stderr,
    ok: !res.stderr.match(/ERROR:/i),
  };
}

function hasColumn(execArgs, table, column) {
  const sql = `SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='${table}' AND column_name='${column}'
  )::text AS value;`;
  const v = runScalar(execArgs, sql).value;
  return v === 't' || v === 'true';
}

function appendExtendedMetrics(environment, execArgs, rows) {
  const present = (table) =>
    rows.some((r) => r.section === 'TABLE' && r.object === table && r.value === 'PRESENT');

  const add = (section, object, key, value, note = '') => {
    rows.push({ environment, section, object, key, value: escapeTsv(value), note: escapeTsv(note) });
  };

  for (const table of TABLE_LIST) {
    if (!present(table)) {
      add('ROW_COUNT', table, 'count', 'SKIPPED_TABLE_ABSENT');
      continue;
    }
    const q = runScalar(execArgs, `SELECT COUNT(*)::text AS value FROM public.${table};`);
    add('ROW_COUNT', table, 'count', q.ok ? q.value : 'ERROR', q.ok ? '' : escapeTsv(q.stderr.slice(0, 120)));
  }

  if (present('properties') && present('enterprises')) {
    add(
      'PROPERTY_ENTERPRISE',
      'properties',
      'null_enterprise',
      runScalar(
        execArgs,
        `SELECT COUNT(*) FILTER (WHERE enterprise_id IS NULL)::text AS value FROM public.properties;`,
      ).value,
    );
    add(
      'PROPERTY_ENTERPRISE',
      'properties',
      'orphan_enterprise',
      runScalar(
        execArgs,
        `SELECT COUNT(*) FILTER (WHERE p.enterprise_id IS NOT NULL AND e.id IS NULL)::text AS value
         FROM public.properties p LEFT JOIN public.enterprises e ON e.id=p.enterprise_id;`,
      ).value,
    );
  } else {
    add('PROPERTY_ENTERPRISE', '', 'state', 'SKIPPED_TABLE_ABSENT');
  }

  if (present('enterprise_users')) {
    add('ENTERPRISE_MEMBERSHIP', 'enterprise_users', 'total', runScalar(execArgs, `SELECT COUNT(*)::text AS value FROM public.enterprise_users;`).value);
    const statusCol = hasColumn(execArgs, 'enterprise_users', 'status');
    if (statusCol) {
      add(
        'ENTERPRISE_MEMBERSHIP',
        'enterprise_users',
        'active',
        runScalar(execArgs, `SELECT COUNT(*) FILTER (WHERE status='active')::text AS value FROM public.enterprise_users;`).value,
      );
      add(
        'ENTERPRISE_MEMBERSHIP',
        'enterprise_users',
        'non_active',
        runScalar(execArgs, `SELECT COUNT(*) FILTER (WHERE status<>'active')::text AS value FROM public.enterprise_users;`).value,
      );
    } else {
      add('ENTERPRISE_MEMBERSHIP', 'enterprise_users', 'active', 'SKIPPED_SCHEMA_MISMATCH');
      add('ENTERPRISE_MEMBERSHIP', 'enterprise_users', 'non_active', 'SKIPPED_SCHEMA_MISMATCH');
    }
    if (present('users')) {
      add(
        'ENTERPRISE_MEMBERSHIP',
        'enterprise_users',
        'orphan_user',
        runScalar(
          execArgs,
          `SELECT COUNT(*) FILTER (WHERE u.id IS NULL)::text AS value FROM public.enterprise_users eu LEFT JOIN public.users u ON u.id=eu.user_id;`,
        ).value,
      );
    }
    if (present('enterprises')) {
      add(
        'ENTERPRISE_MEMBERSHIP',
        'enterprise_users',
        'orphan_enterprise',
        runScalar(
          execArgs,
          `SELECT COUNT(*) FILTER (WHERE e.id IS NULL)::text AS value FROM public.enterprise_users eu LEFT JOIN public.enterprises e ON e.id=eu.enterprise_id;`,
        ).value,
      );
    }
    add(
      'PG3-P04',
      'enterprise_users',
      'orphan_decided_by',
      runScalar(
        execArgs,
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='enterprise_users' AND column_name='decided_by')::text AS value;`,
      ).value,
    );
    add(
      'PG3-P04',
      'enterprise_users',
      'has_revoked_at',
      runScalar(
        execArgs,
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='enterprise_users' AND column_name='revoked_at')::text AS value;`,
      ).value,
    );
  } else {
    add('ENTERPRISE_MEMBERSHIP', '', 'state', 'SKIPPED_TABLE_ABSENT');
    add('PG3-P04', 'enterprise_users', 'state', 'SKIPPED_TABLE_ABSENT');
  }

  if (present('property_users')) {
    add('PROPERTY_MEMBERSHIP', 'property_users', 'total', runScalar(execArgs, `SELECT COUNT(*)::text AS value FROM public.property_users;`).value);
    if (hasColumn(execArgs, 'property_users', 'revoked_at')) {
      add(
        'PROPERTY_MEMBERSHIP',
        'property_users',
        'active',
        runScalar(
          execArgs,
          `SELECT COUNT(*) FILTER (WHERE is_active IS TRUE AND revoked_at IS NULL)::text AS value FROM public.property_users;`,
        ).value,
      );
      add(
        'PROPERTY_MEMBERSHIP',
        'property_users',
        'non_active',
        runScalar(
          execArgs,
          `SELECT COUNT(*) FILTER (WHERE is_active IS NOT TRUE OR revoked_at IS NOT NULL)::text AS value FROM public.property_users;`,
        ).value,
      );
    } else {
      add('PROPERTY_MEMBERSHIP', 'property_users', 'active', 'SKIPPED_SCHEMA_MISMATCH');
      add('PROPERTY_MEMBERSHIP', 'property_users', 'non_active', 'SKIPPED_SCHEMA_MISMATCH');
    }
  } else {
    add('PROPERTY_MEMBERSHIP', '', 'state', 'SKIPPED_TABLE_ABSENT');
  }

  if (present('customer_tenant_relationships')) {
    add(
      'CUSTOMER_RELATIONSHIP',
      'customer_tenant_relationships',
      'total',
      runScalar(execArgs, `SELECT COUNT(*)::text AS value FROM public.customer_tenant_relationships;`).value,
    );
  } else {
    add('CUSTOMER_RELATIONSHIP', '', 'state', 'SKIPPED_TABLE_ABSENT');
  }

  const fkTables = ['properties', 'enterprise_users', 'property_users', 'customer_tenant_relationships'].filter((t) =>
    present(t),
  );
  if (fkTables.length) {
    const inList = fkTables.map((t) => `'${t}'`).join(',');
    const fkSql = `SELECT 'FK' AS section, c.relname AS object, con.conname AS key, pg_get_constraintdef(con.oid) AS value, '' AS note
      FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND con.contype='f' AND c.relname IN (${inList}) ORDER BY c.relname, con.conname;`;
    const res = runSql(execArgs, `BEGIN TRANSACTION READ ONLY;\n${fkSql}\nCOMMIT;`);
    for (const fk of parseRows(res.stdout)) {
      if (fk.object && fk.section === 'FK') add('FK', fk.object, fk.key, fk.value);
    }
  }

  const uniqTables = ['enterprise_users', 'property_users', 'customer_tenant_relationships'].filter((t) => present(t));
  if (uniqTables.length) {
    const inList = uniqTables.map((t) => `'${t}'`).join(',');
    const uSql = `SELECT 'UNIQUE' AS section, c.relname AS object, con.conname AS key, pg_get_constraintdef(con.oid) AS value, '' AS note
      FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND con.contype='u' AND c.relname IN (${inList}) ORDER BY c.relname, con.conname;`;
    for (const u of parseRows(runSql(execArgs, `BEGIN TRANSACTION READ ONLY;\n${uSql}\nCOMMIT;`).stdout)) {
      if (u.object && u.section === 'UNIQUE') add('UNIQUE', u.object, u.key, u.value);
    }
  }

  const rlsTables = ['enterprise_users', 'property_users', 'customer_tenant_relationships'].filter((t) => present(t));
  if (rlsTables.length) {
    const inList = rlsTables.map((t) => `'${t}'`).join(',');
    const rlsSql = `SELECT 'RLS_TABLE' AS section, c.relname AS object, 'relrowsecurity' AS key, c.relrowsecurity::text AS value, '' AS note
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname IN (${inList}) ORDER BY c.relname;`;
    for (const r of parseRows(runSql(execArgs, `BEGIN TRANSACTION READ ONLY;\n${rlsSql}\nCOMMIT;`).stdout)) {
      if (r.object) add('RLS_TABLE', r.object, r.key || 'relrowsecurity', r.value);
    }
    const polSql = `SELECT 'RLS_POLICY' AS section, tablename AS object, policyname AS key,
      permissive || '|' || cmd || '|' || COALESCE(qual,'<NULL>') || '|' || COALESCE(with_check,'<NULL>') AS value, '' AS note
      FROM pg_policies WHERE schemaname='public' AND tablename IN (${inList}) ORDER BY tablename, policyname;`;
    for (const p of parseRows(runSql(execArgs, `BEGIN TRANSACTION READ ONLY;\n${polSql}\nCOMMIT;`).stdout)) {
      if (p.object && p.section === 'RLS_POLICY') add('RLS_POLICY', p.object, p.key, p.value);
    }
  }
}

function collectEnvironment(environment, execArgs) {
  const res = runSql(execArgs, buildSql());
  const rows = [];
  const collectedAt = new Date().toISOString();
  rows.push({ environment, section: 'RUN', object: '', key: 'collected_at', value: collectedAt, note: 'UTC' });
  rows.push({ environment, section: 'RUN', object: '', key: 'ref_commit', value: REF_COMMIT, note: '' });

  if (res.stderr.trim()) {
    rows.push({
      environment,
      section: 'PSQL_STDERR',
      object: '',
      key: 'snippet',
      value: escapeTsv(res.stderr.slice(0, 300)),
      note: `exit=${res.status}`,
    });
  }
  if (res.status !== 0 && !res.stdout.trim()) {
    rows.push({
      environment,
      section: 'ERROR',
      object: 'psql',
      key: 'exit',
      value: String(res.status),
      note: escapeTsv(res.stderr.slice(0, 200)),
    });
    return rows;
  }

  const parsed = parseRows(res.stdout);
  for (const r of parsed) {
    if (!r.section || r.section === 'section' || r.object === '?column?') continue;
    rows.push({
      environment,
      section: r.section,
      object: r.object ?? '',
      key: r.key ?? '',
      value: escapeTsv(r.value ?? ''),
      note: escapeTsv(r.note ?? ''),
    });
  }

  const readOnly = rows.find((x) => x.section === 'META' && x.key === 'transaction_read_only')?.value;
  if (readOnly && readOnly !== 'on') {
    rows.push({
      environment,
      section: 'ERROR',
      object: '',
      key: 'read_only_gate',
      value: 'ABORT',
      note: `read_only=${readOnly}`,
    });
    return rows;
  }

  appendExtendedMetrics(environment, execArgs, rows);
  return rows;
}

function writeTsv(environment, rows) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const header = 'environment\tsection\tobject\tkey\tvalue\tnote\n';
  const dataRows = rows.filter((r) => !(r.section === 'RUN' && r.key === 'tsv_sha256'));
  const body = dataRows.map((r) => `${r.environment}\t${r.section}\t${r.object}\t${r.key}\t${r.value}\t${r.note}`).join('\n');
  let content = `${header}${body}\n`;
  const sha = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
  content += `${environment}\tRUN\t\ttsv_sha256\t${sha}\t\n`;
  const file = path.join(OUT_DIR, `pg5-validation-${environment}.tsv`);
  fs.writeFileSync(file, content, 'utf8');
  return { file, sha };
}

for (const [env, execArgs] of Object.entries(EXEC)) {
  const rows = collectEnvironment(env, execArgs);
  const { file, sha } = writeTsv(env, rows);
  console.log(`${env}: ${path.relative(REPO_ROOT, file)} sha256=${sha}`);
}