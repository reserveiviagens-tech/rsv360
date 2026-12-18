/**
 * B2 — no ghost owner (memory + static contract).
 *
 * C36-ID-06 already removed the "first active property as fabricated owner"
 * fallback from `listPropertiesByUser`. This fatia locks the invariant with
 * regression tests that fail if that anti-pattern returns.
 *
 * WHAT IS REAL: PropertyRepository memory path + source text.
 * No DATABASE_URL / MULTI_PROPERTY_USE_DB / DDL.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { PropertyRepository } from '../../../../server/modules/multi-property/db/property.repository';

const REPO_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/db/property.repository.ts',
);

describe('B2 — no ghost owner (memory fallback)', () => {
  let repo: PropertyRepository;

  beforeEach(() => {
    repo = new PropertyRepository();
    repo.resetMemoryFallbackForTests();
  });

  it('seed liga apenas user 1; outro userId não herda a property seed como owner', async () => {
    const seedListed = await repo.listPropertiesByUser(1);
    expect(seedListed.length).toBeGreaterThanOrEqual(1);
    expect(seedListed[0]?.id).toBe(1);
    expect(seedListed[0]?.role).toBe('owner');

    const stranger = await repo.listPropertiesByUser(999);
    expect(stranger).toEqual([]);
    expect(await repo.getDefaultPropertyForUser(999)).toBeNull();
    expect(await repo.validateUserAccess(1, 999)).toBe(false);
  });

  it('criar property sem addUserToProperty não concede listagem a terceiros', async () => {
    const created = await repo.createProperty({ owner_id: 10, name: 'Sem vínculo ACL' });
    // createProperty alone does not create property_users in memory path
    // (service layer adds owner — repository must not invent one).
    expect(await repo.listPropertiesByUser(10)).toEqual([]);
    expect(await repo.listPropertiesByUser(1).then((rows) => rows.some((r) => r.id === created.id))).toBe(
      false,
    );
  });

  it('após addUserToProperty, só o user ligado vê a property; role vem do link', async () => {
    const created = await repo.createProperty({ owner_id: 10, name: 'Com vínculo' });
    await repo.addUserToProperty(created.id, 42, 'manager');

    const for42 = await repo.listPropertiesByUser(42);
    expect(for42).toHaveLength(1);
    expect(for42[0]?.id).toBe(created.id);
    expect(for42[0]?.role).toBe('manager');

    expect(await repo.listPropertiesByUser(7)).toEqual([]);
    expect(await repo.getDefaultPropertyForUser(7)).toBeNull();
  });

  it('removeUserFromProperty remove da listagem (sem cair em property global)', async () => {
    const created = await repo.createProperty({ owner_id: 1, name: 'Temp' });
    await repo.addUserToProperty(created.id, 55, 'staff');
    expect(await repo.listPropertiesByUser(55)).toHaveLength(1);

    await repo.removeUserFromProperty(created.id, 55);
    expect(await repo.listPropertiesByUser(55)).toEqual([]);
    expect(await repo.getDefaultPropertyForUser(55)).toBeNull();
  });
});

describe('B2 — static anti-pattern guard', () => {
  it('listPropertiesByUser não contém fallback para primeira property / role owner fabricado', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    const methodStart = src.indexOf('async listPropertiesByUser');
    expect(methodStart).toBeGreaterThan(-1);
    // Include preceding JSDoc (B2 / C36-ID-06) with the method body.
    const blockStart = Math.max(0, src.lastIndexOf('/**', methodStart));
    const nextMethod = src.indexOf('async getPropertyBySlug', methodStart + 1);
    const body = src.slice(blockStart, nextMethod > 0 ? nextMethod : undefined);

    expect(body).not.toMatch(/if\s*\(\s*!result\.length/);
    expect(body).not.toMatch(/this\.properties\.size/);
    expect(body).not.toMatch(/role:\s*['"]owner['"]/);
    expect(body).not.toMatch(/first\s*=\s*Array\.from\(\s*this\.properties/);
    expect(body).toMatch(/C36-ID-06/);
    expect(body).toMatch(/\bB2\b/);
  });
});
