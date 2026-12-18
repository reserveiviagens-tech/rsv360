/**
 * D1 — property_users.user_id FK via versioned migration; boot must not own DDL.
 * No DATABASE_URL / no migrate / no production DB.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

const SQL_063 = join(__dirname, '../../../drizzle/0063_property_users_user_fk.sql');
const SQL_062 = join(__dirname, '../../../drizzle/0062_refund_requests.sql');
const JOURNAL = join(__dirname, '../../../drizzle/meta/_journal.json');
const SNAPSHOT = join(__dirname, '../../../drizzle/meta/0063_snapshot.json');
const REPO_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/db/property.repository.ts',
);

describe('D1 — migration 0063 property_users.user_id FK', () => {
  it('arquivo de migration existe', () => {
    expect(existsSync(SQL_063)).toBe(true);
  });

  it('FK user_id → users RESTRICT e recusa órfãos', () => {
    const sql = readFileSync(SQL_063, 'utf8');
    expect(sql).toMatch(/\bD1\b/);
    expect(sql).toMatch(/property_users_user_id_fkey/);
    expect(sql).toMatch(/REFERENCES users\(id\) ON DELETE RESTRICT/i);
    expect(sql).toMatch(/orphans exist/i);
    expect(sql).not.toMatch(/DELETE FROM property_users/i);
    expect(sql).not.toMatch(/DROP TABLE/i);
  });

  it('não recria a tabela drizzle properties', () => {
    const sql = readFileSync(SQL_063, 'utf8');
    expect(sql).not.toMatch(/CREATE TABLE IF NOT EXISTS properties/i);
  });

  it('0062 permanece intacta', () => {
    const sql062 = readFileSync(SQL_062, 'utf8');
    expect(sql062).not.toMatch(/property_users_user_id_fkey/);
  });

  it('journal idx 63 e snapshot 0063', () => {
    const journal = JSON.parse(readFileSync(JOURNAL, 'utf8')) as {
      entries: Array<{ idx: number; tag: string; when: number }>;
    };
    const e63 = journal.entries.find((e) => e.idx === 63);
    expect(e63?.tag).toBe('0063_property_users_user_fk');
    const e62 = journal.entries.find((e) => e.idx === 62);
    expect(e62?.when).toBeLessThan(e63!.when);
    expect(existsSync(SNAPSHOT)).toBe(true);
  });
});

describe('D1 — boot sem DDL', () => {
  it('PropertyRepository.init não cria nem altera tabelas', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    const initStart = src.indexOf('async init()');
    expect(initStart).toBeGreaterThan(-1);
    const nextMethod = src.indexOf('private propertyFromRow', initStart);
    const initBody = src.slice(initStart, nextMethod);
    expect(initBody).toMatch(/\bD1\b/);
    expect(initBody).not.toMatch(/create table if not exists/i);
    expect(initBody).not.toMatch(/alter table if exists/i);
  });
});
