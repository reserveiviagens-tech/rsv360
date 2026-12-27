/**
 * PG-5 read-only supplement — migrations export, properties constraints, RLS policies, L×S diff.
 * No migrate / DDL / DML.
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

const POLICY_TABLES = [
  'enterprises',
  'properties',
  'users',
  'customers',
  'enterprise_users',
  'property_users',
  'customer_tenant_relationships',
];

const MIGRATION_0070_FK = {
  name: 'properties_enterprise_id_fkey',
  def: 'FOREIGN KEY (enterprise_id) REFERENCES enterprises(id) ON DELETE RESTRICT',
};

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
  }
  const parsed = parseRows(stdout);
  return parsed[0]?.value ?? '';
}

function runScalar(execArgs, sql) {
  const wrapped = `BEGIN TRANSACTION READ ONLY;\n${sql}\nCOMMIT;`;
  const res = runSql(execArgs, wrapped);
  return { value: parseScalar(res.stdout), stderr: res.stderr, ok: !res.stderr.match(/ERROR:/i) };
}

function loadRepoJournal() {
  const journalPath = path.join(REPO_ROOT, 'backend', 'drizzle', 'meta', '_journal.json');
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
  return journal.entries.map((e) => ({
    journalIdx: e.idx,
    tag: e.tag,
    when: String(e.when),
  }));
}

function collectMigrations(environment, execArgs) {
  const sql = `
BEGIN TRANSACTION READ ONLY;

SELECT 'META' AS section, '' AS object, 'transaction_read_only' AS key,
  current_setting('transaction_read_only') AS value, '' AS note;

SELECT 'DRIZZLE_MIGRATION' AS section, m.id::text AS object, 'hash' AS key, m.hash AS value, '' AS note
FROM drizzle.__drizzle_migrations m
ORDER BY m.id;

SELECT 'DRIZZLE_MIGRATION' AS section, m.id::text AS object, 'created_at' AS key, m.created_at::text AS value, '' AS note
FROM drizzle.__drizzle_migrations m
ORDER BY m.id;

COMMIT;
`;
  const res = runSql(execArgs, sql);
  const rows = [];
  rows.push({ environment, section: 'RUN', object: '', key: 'collected_at', value: new Date().toISOString(), note: 'UTC' });
  rows.push({ environment, section: 'RUN', object: '', key: 'ref_commit', value: REF_COMMIT, note: '' });
  rows.push({ environment, section: 'RUN', object: '', key: 'artifact', value: `pg5-validation-migrations-${environment}.tsv`, note: '' });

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

  for (const r of parseRows(res.stdout)) {
    if (!r.section || r.section === 'section') continue;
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
  if (readOnly !== 'on') {
    rows.push({ environment, section: 'ERROR', object: '', key: 'read_only_gate', value: 'ABORT', note: readOnly ?? 'missing' });
    return { rows, byId: new Map() };
  }

  const byId = new Map();
  for (const r of rows.filter((x) => x.section === 'DRIZZLE_MIGRATION')) {
    const id = r.object;
    if (!byId.has(id)) byId.set(id, { id, hash: '', created_at: '' });
    const rec = byId.get(id);
    if (r.key === 'hash') rec.hash = r.value;
    if (r.key === 'created_at') rec.created_at = r.value;
  }
  rows.push({
    environment,
    section: 'DRIZZLE_COUNT',
    object: '__drizzle_migrations',
    key: 'count',
    value: String(byId.size),
    note: '',
  });

  return { rows, byId };
}

function tableState(execArgs, table) {
  const v = runScalar(
    execArgs,
    `SELECT CASE WHEN to_regclass('public.${table}') IS NULL THEN 'ABSENT' ELSE 'PRESENT' END AS value;`,
  ).value;
  return v === 'PRESENT' ? 'PRESENT' : 'ABSENT';
}

function collectPropertiesConstraints(environment, execArgs) {
  const present = tableState(execArgs, 'properties') === 'PRESENT';
  const rows = [];
  rows.push({ environment, section: 'RUN', object: '', key: 'collected_at', value: new Date().toISOString(), note: 'UTC' });
  rows.push({ environment, section: 'RUN', object: '', key: 'ref_commit', value: REF_COMMIT, note: '' });
  rows.push({
    environment,
    section: 'RUN',
    object: '',
    key: 'artifact',
    value: `pg5-validation-properties-constraints-${environment}.tsv`,
    note: '',
  });
  rows.push({
    environment,
    section: 'TABLE',
    object: 'properties',
    key: 'state',
    value: present ? 'PRESENT' : 'ABSENT',
    note: '',
  });
  rows.push({
    environment,
    section: 'MIGRATION_0070_EXPECT',
    object: 'properties',
    key: MIGRATION_0070_FK.name,
    value: MIGRATION_0070_FK.def,
    note: 'from 0070_tenancy_membership.sql',
  });

  if (!present) {
    rows.push({
      environment,
      section: 'MIGRATION_0070_CROSS',
      object: 'properties',
      key: MIGRATION_0070_FK.name,
      value: 'SKIPPED_TABLE_ABSENT',
      note: '',
    });
    return rows;
  }

  const sql = `
BEGIN TRANSACTION READ ONLY;
SELECT 'PROPERTIES_CONSTRAINT' AS section, con.conname AS object, con.contype::text AS key,
  pg_get_constraintdef(con.oid) AS value, '' AS note
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'properties'
ORDER BY con.contype, con.conname;
COMMIT;
`;
  const res = runSql(execArgs, sql);
  const constraints = parseRows(res.stdout).filter((r) => r.section === 'PROPERTIES_CONSTRAINT');
  for (const c of constraints) {
    rows.push({
      environment,
      section: c.section,
      object: c.object,
      key: c.key,
      value: escapeTsv(c.value),
      note: '',
    });
  }

  const fk = constraints.find((c) => c.object === MIGRATION_0070_FK.name && c.key === 'f');
  let cross = 'ABSENT';
  if (fk) {
    const norm = fk.value.replace(/\s+/g, ' ').toUpperCase();
    const expectNorm = `FOREIGN KEY (ENTERPRISE_ID) REFERENCES ENTERPRISES(ID) ON DELETE RESTRICT`;
    cross = norm.includes('ENTERPRISE_ID') && norm.includes('ENTERPRISES') ? 'PRESENT_MATCH_0070' : 'PRESENT_DIVERGENT';
    if (cross === 'PRESENT_MATCH_0070' && !norm.includes('RESTRICT')) {
      cross = 'PRESENT_PARTIAL_MATCH';
    }
    if (norm === expectNorm) cross = 'PRESENT_EXACT_0070';
  }
  rows.push({
    environment,
    section: 'MIGRATION_0070_CROSS',
    object: 'properties',
    key: MIGRATION_0070_FK.name,
    value: cross,
    note: fk ? escapeTsv(fk.value) : '',
  });

  const colSql = `
BEGIN TRANSACTION READ ONLY;
SELECT 'PROPERTIES_COLUMN' AS section, column_name AS object, 'data_type' AS key, data_type AS value, is_nullable AS note
FROM information_schema.columns
WHERE table_schema='public' AND table_name='properties' AND column_name IN ('enterprise_id','id')
ORDER BY column_name;
COMMIT;
`;
  for (const c of parseRows(runSql(execArgs, colSql).stdout).filter((r) => r.section === 'PROPERTIES_COLUMN')) {
    rows.push({
      environment,
      section: c.section,
      object: c.object,
      key: c.key,
      value: escapeTsv(c.value),
      note: escapeTsv(c.note ?? ''),
    });
  }

  return rows;
}

function collectRlsPolicies(environment, execArgs) {
  const rows = [];
  rows.push({ environment, section: 'RUN', object: '', key: 'collected_at', value: new Date().toISOString(), note: 'UTC' });
  rows.push({ environment, section: 'RUN', object: '', key: 'ref_commit', value: REF_COMMIT, note: '' });
  rows.push({
    environment,
    section: 'RUN',
    object: '',
    key: 'artifact',
    value: `pg5-validation-rls-policies-${environment}.tsv`,
    note: '',
  });

  const presentTables = [];
  for (const table of POLICY_TABLES) {
    const state = tableState(execArgs, table);
    rows.push({ environment, section: 'TABLE', object: table, key: 'state', value: state, note: '' });
    if (state === 'PRESENT') presentTables.push(table);
  }

  if (!presentTables.length) {
    rows.push({ environment, section: 'RLS_SCAN', object: '', key: 'state', value: 'NO_TABLES_PRESENT', note: '' });
    return rows;
  }

  const inList = presentTables.map((t) => `'${t}'`).join(',');
  const sql = `
BEGIN TRANSACTION READ ONLY;
SELECT 'RLS_TABLE' AS section, c.relname AS object, 'relrowsecurity' AS key, c.relrowsecurity::text AS value, '' AS note
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN (${inList}) ORDER BY c.relname;
SELECT 'RLS_TABLE' AS section, c.relname AS object, 'forcerowsecurity' AS key, c.relforcerowsecurity::text AS value, '' AS note
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN (${inList}) ORDER BY c.relname;
SELECT 'RLS_POLICY' AS section, tablename AS object, policyname AS key,
  permissive || '|' || COALESCE(array_to_string(roles, ','), '') || '|' || cmd || '|' || COALESCE(qual, '<NULL>') || '|' || COALESCE(with_check, '<NULL>') AS value, '' AS note
FROM pg_policies WHERE schemaname = 'public' AND tablename IN (${inList})
ORDER BY tablename, policyname;
COMMIT;
`;
  const res = runSql(execArgs, sql);
  for (const r of parseRows(res.stdout)) {
    if (!r.section || r.section === 'section') continue;
    rows.push({
      environment,
      section: r.section,
      object: r.object ?? '',
      key: r.key ?? '',
      value: escapeTsv(r.value ?? ''),
      note: '',
    });
  }

  const policyCount = rows.filter((x) => x.section === 'RLS_POLICY').length;
  rows.push({
    environment,
    section: 'RLS_SCAN',
    object: '',
    key: 'policy_count',
    value: String(policyCount),
    note: `tables=${presentTables.join(',')}`,
  });

  return rows;
}

function writeTsv(environment, rows, basename) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const header = 'environment\tsection\tobject\tkey\tvalue\tnote\n';
  const dataRows = rows.filter((r) => !(r.section === 'RUN' && r.key === 'tsv_sha256'));
  const body = dataRows.map((r) => `${r.environment}\t${r.section}\t${r.object}\t${r.key}\t${r.value}\t${r.note}`).join('\n');
  let content = `${header}${body}\n`;
  const sha = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
  content += `${environment}\tRUN\t\ttsv_sha256\t${sha}\t\n`;
  const file = path.join(OUT_DIR, basename);
  fs.writeFileSync(file, content, 'utf8');
  return { file, sha };
}

function buildMigrationDiff(lById, sById, journal) {
  const rows = [];
  const env = 'DIFF';
  rows.push({ environment: env, section: 'RUN', object: '', key: 'collected_at', value: new Date().toISOString(), note: 'UTC' });
  rows.push({ environment: env, section: 'RUN', object: '', key: 'ref_commit', value: REF_COMMIT, note: '' });
  rows.push({ environment: env, section: 'RUN', object: '', key: 'artifact', value: 'pg5-validation-migrations-diff.tsv', note: '' });

  const allIds = new Set([...lById.keys(), ...sById.keys()]);
  const sortedIds = [...allIds].sort((a, b) => Number(a) - Number(b));

  for (const id of sortedIds) {
    const l = lById.get(id);
    const s = sById.get(id);
    let presence = 'BOTH';
    if (l && !s) presence = 'L_ONLY';
    if (!l && s) presence = 'S_ONLY';
    rows.push({ environment: env, section: 'MIGRATION_ID', object: id, key: 'presence', value: presence, note: '' });

    if (l && s) {
      const hashMatch = l.hash === s.hash ? 'true' : 'false';
      const createdMatch = l.created_at === s.created_at ? 'true' : 'false';
      rows.push({ environment: env, section: 'MIGRATION_ID', object: id, key: 'hash_match', value: hashMatch, note: '' });
      rows.push({
        environment: env,
        section: 'MIGRATION_ID',
        object: id,
        key: 'created_at_match',
        value: createdMatch,
        note: '',
      });
      if (hashMatch === 'false') {
        rows.push({
          environment: env,
          section: 'MIGRATION_ID',
          object: id,
          key: 'hash_L',
          value: escapeTsv(l.hash.slice(0, 16)) + '…',
          note: 'truncated',
        });
        rows.push({
          environment: env,
          section: 'MIGRATION_ID',
          object: id,
          key: 'hash_S',
          value: escapeTsv(s.hash.slice(0, 16)) + '…',
          note: 'truncated',
        });
      }
    } else if (l) {
      rows.push({
        environment: env,
        section: 'MIGRATION_ID',
        object: id,
        key: 'hash_L',
        value: escapeTsv(l.hash.slice(0, 16)) + '…',
        note: 'truncated',
      });
    } else if (s) {
      rows.push({
        environment: env,
        section: 'MIGRATION_ID',
        object: id,
        key: 'hash_S',
        value: escapeTsv(s.hash.slice(0, 16)) + '…',
        note: 'truncated',
      });
    }
  }

  const lCount = lById.size;
  const sCount = sById.size;
  rows.push({ environment: env, section: 'SUMMARY', object: 'L', key: 'migration_count', value: String(lCount), note: '' });
  rows.push({ environment: env, section: 'SUMMARY', object: 'S', key: 'migration_count', value: String(sCount), note: '' });
  rows.push({
    environment: env,
    section: 'SUMMARY',
    object: 'L∩S',
    key: 'id_count_both',
    value: String(sortedIds.filter((id) => lById.has(id) && sById.has(id)).length),
    note: '',
  });
  rows.push({
    environment: env,
    section: 'SUMMARY',
    object: 'L_only',
    key: 'id_count',
    value: String(sortedIds.filter((id) => lById.has(id) && !sById.has(id)).length),
    note: '',
  });
  rows.push({
    environment: env,
    section: 'SUMMARY',
    object: 'S_only',
    key: 'id_count',
    value: String(sortedIds.filter((id) => !lById.has(id) && sById.has(id)).length),
    note: '',
  });

  const journalByWhen = new Map(journal.map((j) => [j.when, j]));
  const byCreatedL = new Map([...lById.values()].map((m) => [m.created_at, m]));
  const byCreatedS = new Map([...sById.values()].map((m) => [m.created_at, m]));
  const allCreated = new Set([...byCreatedL.keys(), ...byCreatedS.keys()]);
  const sortedCreated = [...allCreated].sort((a, b) => Number(a) - Number(b));

  for (const ca of sortedCreated) {
    const l = byCreatedL.get(ca);
    const s = byCreatedS.get(ca);
    let presence = 'BOTH';
    if (l && !s) presence = 'L_ONLY';
    if (!l && s) presence = 'S_ONLY';
    rows.push({
      environment: env,
      section: 'CREATED_AT',
      object: ca,
      key: 'presence',
      value: presence,
      note: '',
    });
    if (l && s) {
      rows.push({
        environment: env,
        section: 'CREATED_AT',
        object: ca,
        key: 'hash_match',
        value: l.hash === s.hash ? 'true' : 'false',
        note: '',
      });
      rows.push({
        environment: env,
        section: 'CREATED_AT',
        object: ca,
        key: 'id_L',
        value: l.id,
        note: '',
      });
      rows.push({
        environment: env,
        section: 'CREATED_AT',
        object: ca,
        key: 'id_S',
        value: s.id,
        note: '',
      });
    }
  }

  const journalWhen = new Map(journal.map((j) => [j.when, j.tag]));
  const maxL = sortedCreated.filter((ca) => byCreatedL.has(ca)).at(-1) ?? '';
  const maxS = sortedCreated.filter((ca) => byCreatedS.has(ca)).at(-1) ?? '';
  rows.push({
    environment: env,
    section: 'SUMMARY',
    object: 'L',
    key: 'max_created_at',
    value: maxL,
    note: journalWhen.get(maxL) ?? '',
  });
  rows.push({
    environment: env,
    section: 'SUMMARY',
    object: 'S',
    key: 'max_created_at',
    value: maxS,
    note: journalWhen.get(maxS) ?? '',
  });
  rows.push({
    environment: env,
    section: 'SUMMARY',
    object: 'note',
    key: 'id_not_comparable',
    value: 'true',
    note: 'Compare by created_at; drizzle.__drizzle_migrations.id is per-environment serial',
  });

  for (const tag of ['1788578000000', '1788579000000', '1788580000000']) {
    const j = journalByWhen.get(tag);
    const tagName = j?.tag ?? tag;
    const lHit = [...lById.values()].some((m) => m.created_at === tag);
    const sHit = [...sById.values()].some((m) => m.created_at === tag);
    rows.push({
      environment: env,
      section: 'PG5_TAG',
      object: tagName,
      key: 'created_at_ms',
      value: tag,
      note: '',
    });
    rows.push({
      environment: env,
      section: 'PG5_TAG',
      object: tagName,
      key: 'recorded_L',
      value: lHit ? 'true' : 'false',
      note: '',
    });
    rows.push({
      environment: env,
      section: 'PG5_TAG',
      object: tagName,
      key: 'recorded_S',
      value: sHit ? 'true' : 'false',
      note: '',
    });
  }

  return rows;
}

const journal = loadRepoJournal();
const results = {};

for (const [env, execArgs] of Object.entries(EXEC)) {
  const { rows, byId } = collectMigrations(env, execArgs);
  const w1 = writeTsv(env, rows, `pg5-validation-migrations-${env}.tsv`);
  const w2 = writeTsv(env, collectPropertiesConstraints(env, execArgs), `pg5-validation-properties-constraints-${env}.tsv`);
  const w3 = writeTsv(env, collectRlsPolicies(env, execArgs), `pg5-validation-rls-policies-${env}.tsv`);
  results[env] = { byId, w1, w2, w3 };
}

const diffRows = buildMigrationDiff(results.L.byId, results.S.byId, journal);
const wDiff = writeTsv('DIFF', diffRows, 'pg5-validation-migrations-diff.tsv');

console.log(JSON.stringify({ L: results.L.w1, S: results.S.w1, diff: wDiff }, null, 2));