/**
 * B1 — PropertyRepository DB-mode ACL via parameterized SQL.
 *
 * WHAT IS REAL: PropertyRepository methods + SQL shape.
 * WHAT IS SUBSTITUTED: query runner (in-memory tables). No DATABASE_URL, no DDL, no prod DB.
 */
import { PropertyRepository } from '../../../../server/modules/multi-property/db/property.repository';

type Row = Record<string, unknown>;

function createInMemorySqlRunner() {
  let nextPropertyId = 1;
  let nextLinkId = 1;
  const properties: Row[] = [];
  const links: Row[] = [];

  const normalize = (sql: string) => sql.replace(/\s+/g, ' ').trim().toLowerCase();

  return async (sql: string, params: unknown[] = []) => {
    const s = normalize(sql);

    if (s.startsWith('insert into properties')) {
      const row: Row = {
        id: nextPropertyId++,
        owner_id: params[0],
        name: params[1],
        slug: params[2],
        type: params[3],
        description: params[4],
        address_street: params[5],
        address_city: params[6],
        address_state: params[7],
        address_zip: params[8],
        address_country: params[9],
        phone: params[10],
        email: params[11],
        website: params[12],
        logo_url: params[13],
        timezone: params[14],
        currency: params[15],
        check_in_time: params[16],
        check_out_time: params[17],
        total_rooms: params[18],
        star_rating: params[19],
        amenities: params[20],
        settings: params[21],
        is_active: params[22],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      properties.push(row);
      return { rows: [row] };
    }

    if (s.startsWith('select * from properties where id =')) {
      const found = properties.find((p) => Number(p.id) === Number(params[0]));
      return { rows: found ? [found] : [] };
    }

    if (s.startsWith('select * from properties where slug =')) {
      const found = properties.find((p) => p.slug === params[0]);
      return { rows: found ? [found] : [] };
    }

    if (s.startsWith('update properties set is_active = false')) {
      const found = properties.find((p) => Number(p.id) === Number(params[0]));
      if (!found) return { rows: [] };
      found.is_active = false;
      return { rows: [{ id: found.id }] };
    }

    if (s.startsWith('update properties set')) {
      const id = Number(params[0]);
      const idx = properties.findIndex((p) => Number(p.id) === id);
      if (idx < 0) return { rows: [] };
      const row = properties[idx];
      Object.assign(row, {
        owner_id: params[1],
        name: params[2],
        slug: params[3],
        type: params[4],
        description: params[5],
        address_street: params[6],
        address_city: params[7],
        address_state: params[8],
        address_zip: params[9],
        address_country: params[10],
        phone: params[11],
        email: params[12],
        website: params[13],
        logo_url: params[14],
        timezone: params[15],
        currency: params[16],
        check_in_time: params[17],
        check_out_time: params[18],
        total_rooms: params[19],
        star_rating: params[20],
        amenities: params[21],
        settings: params[22],
        is_active: params[23],
        updated_at: new Date().toISOString(),
      });
      return { rows: [row] };
    }

    if (s.startsWith('insert into property_users')) {
      const propertyId = Number(params[0]);
      const userId = Number(params[1]);
      const role = String(params[2]);
      const existing = links.find(
        (l) => Number(l.property_id) === propertyId && Number(l.user_id) === userId,
      );
      if (existing) {
        existing.role = role;
        existing.is_active = true;
        existing.updated_at = new Date().toISOString();
        return { rows: [existing] };
      }
      const row: Row = {
        id: nextLinkId++,
        property_id: propertyId,
        user_id: userId,
        role,
        permissions: '[]',
        invited_at: new Date().toISOString(),
        accepted_at: new Date().toISOString(),
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      links.push(row);
      return { rows: [row] };
    }

    if (s.includes('from property_users pu') && s.includes('inner join properties')) {
      const userId = Number(params[0]);
      const rows = links
        .filter((l) => Number(l.user_id) === userId && l.is_active === true)
        .map((l) => {
          const p = properties.find((x) => Number(x.id) === Number(l.property_id) && x.is_active !== false);
          if (!p) return null;
          return { ...p, link_role: l.role };
        })
        .filter(Boolean) as Row[];
      rows.sort((a, b) => Number(a.id) - Number(b.id));
      return { rows };
    }

    if (s.startsWith('select * from property_users where property_id =') && s.includes('user_id =')) {
      const found = links.find(
        (l) =>
          Number(l.property_id) === Number(params[0]) &&
          Number(l.user_id) === Number(params[1]) &&
          l.is_active === true,
      );
      return { rows: found ? [found] : [] };
    }

    if (s.startsWith('select * from property_users where property_id =') && s.includes('is_active = true')) {
      return {
        rows: links.filter((l) => Number(l.property_id) === Number(params[0]) && l.is_active === true),
      };
    }

    if (s.startsWith('update property_users set is_active = false')) {
      const found = links.find(
        (l) =>
          Number(l.property_id) === Number(params[0]) &&
          Number(l.user_id) === Number(params[1]) &&
          l.is_active === true,
      );
      if (!found) return { rows: [] };
      found.is_active = false;
      return { rows: [{ id: found.id }] };
    }

    if (s.startsWith('update property_users set role =')) {
      const found = links.find(
        (l) =>
          Number(l.property_id) === Number(params[0]) &&
          Number(l.user_id) === Number(params[1]) &&
          l.is_active === true,
      );
      if (!found) return { rows: [] };
      found.role = params[2];
      return { rows: [found] };
    }

    throw new Error(`Unhandled SQL in fake runner: ${s.slice(0, 120)}`);
  };
}

describe('B1 PropertyRepository SQL ACL', () => {
  let repo: PropertyRepository;

  beforeEach(() => {
    repo = new PropertyRepository();
    repo.setQueryRunnerForTests(createInMemorySqlRunner());
  });

  it('validateUserAccess / getUserAccess leem property_users via SQL', async () => {
    const property = await repo.createProperty({ owner_id: 10, name: 'Hotel SQL' });
    await repo.addUserToProperty(property.id, 42, 'manager');

    expect(await repo.validateUserAccess(property.id, 42)).toBe(true);
    expect(await repo.validateUserAccess(property.id, 99)).toBe(false);

    const access = await repo.getUserAccess(property.id, 42);
    expect(access?.user_id).toBe(42);
    expect(access?.role).toBe('manager');
    expect(access?.is_active).toBe(true);
  });

  it('listPropertiesByUser não inventa owner global sem link', async () => {
    await repo.createProperty({ owner_id: 1, name: 'Órfã' });
    const listed = await repo.listPropertiesByUser(999);
    expect(listed).toEqual([]);
    expect(await repo.getDefaultPropertyForUser(999)).toBeNull();
  });

  it('listPropertiesByUser retorna só properties com link ativo', async () => {
    const a = await repo.createProperty({ owner_id: 1, name: 'A' });
    const b = await repo.createProperty({ owner_id: 1, name: 'B' });
    await repo.addUserToProperty(a.id, 7, 'staff');
    await repo.addUserToProperty(b.id, 7, 'owner');

    const listed = await repo.listPropertiesByUser(7);
    expect(listed.map((p) => p.id).sort()).toEqual([a.id, b.id].sort());
    expect(listed.every((p) => typeof p.role === 'string')).toBe(true);

    await repo.removeUserFromProperty(a.id, 7);
    const after = await repo.listPropertiesByUser(7);
    expect(after.map((p) => p.id)).toEqual([b.id]);
    expect(await repo.getDefaultPropertyForUser(7)).toBe(b.id);
  });

  it('CRUD property round-trip via SQL', async () => {
    const created = await repo.createProperty({ owner_id: 3, name: 'Persistida', total_rooms: 12 });
    const got = await repo.getProperty(created.id);
    expect(got?.name).toBe('Persistida');
    expect(got?.total_rooms).toBe(12);

    const updated = await repo.updateProperty(created.id, { name: 'Atualizada' });
    expect(updated?.name).toBe('Atualizada');

    expect(await repo.deleteProperty(created.id)).toBe(true);
    const soft = await repo.getProperty(created.id);
    expect(soft?.is_active).toBe(false);
  });

  it('queries usam placeholders ($1) — sem concatenação de userId/propertyId', async () => {
    const seen: string[] = [];
    const inner = createInMemorySqlRunner();
    repo.setQueryRunnerForTests(async (sql, params) => {
      seen.push(sql);
      return inner(sql, params);
    });

    const property = await repo.createProperty({ owner_id: 1, name: 'X' });
    await repo.addUserToProperty(property.id, 42, 'staff');
    await repo.validateUserAccess(property.id, 42);
    await repo.listPropertiesByUser(42);

    expect(seen.some((sql) => /\$1/.test(sql))).toBe(true);
    expect(seen.every((sql) => !/user_id\s*=\s*42/.test(sql))).toBe(true);
    expect(seen.every((sql) => !new RegExp(`property_id\\s*=\\s*${property.id}`).test(sql))).toBe(true);
  });
});
