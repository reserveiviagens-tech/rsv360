import { Pool } from 'pg';
import type { Property, PropertyUser } from './schema';

const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;

type QueryResult = { rows: any[] };
type QueryFn = (sql: string, params?: unknown[]) => Promise<QueryResult>;

function nowIso() {
  return new Date().toISOString();
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function slugify(value: string) {
  return String(value || 'propriedade')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function toNumber(value: any, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * B1 — ACL / property persistence.
 * - Memory fallback: Maps (tests / MULTI_PROPERTY_USE_DB !== 'true').
 * - DB mode: parameterized SQL is the source of truth (no silent Map reads).
 */
export class PropertyRepository {
  private useFallback = false;
  private queryFn: QueryFn | null = null;
  private properties = new Map<number, Property>();
  private propertyUsers = new Map<number, PropertyUser>();
  private nextId = { properties: 1, propertyUsers: 1 };

  /** @internal Test seam — routes CRUD/ACL through a fake query runner (no DDL / no prod DB). */
  setQueryRunnerForTests(fn: QueryFn): void {
    this.queryFn = fn;
    this.useFallback = false;
    this.properties.clear();
    this.propertyUsers.clear();
  }

  /** @internal */
  resetMemoryFallbackForTests(): void {
    this.queryFn = null;
    this.useFallback = true;
    this.properties.clear();
    this.propertyUsers.clear();
    this.nextId = { properties: 1, propertyUsers: 1 };
    this.seedDefaultPropertyInMemory();
  }

  private usesDb(): boolean {
    return !this.useFallback;
  }

  private async dbQuery(sql: string, params: unknown[] = []): Promise<QueryResult> {
    if (this.queryFn) {
      return this.queryFn(sql, params);
    }
    if (!pool) {
      throw new Error('PropertyRepository: DATABASE_URL pool unavailable in DB mode');
    }
    return pool.query(sql, params);
  }

  async init() {
    try {
      if (!pool || process.env.NODE_ENV === 'test' || process.env.MULTI_PROPERTY_USE_DB !== 'true') {
        this.useFallback = true;
        this.seedDefaultPropertyInMemory();
        return { fallback: true };
      }

      await pool.query(`
        create table if not exists properties (
          id serial primary key,
          owner_id integer not null,
          name varchar(200) not null,
          slug varchar(100),
          type varchar(50) default 'hotel',
          description text,
          address_street varchar(255),
          address_city varchar(100),
          address_state varchar(50),
          address_zip varchar(20),
          address_country varchar(50) default 'Brasil',
          phone varchar(50),
          email varchar(255),
          website varchar(255),
          logo_url text,
          timezone varchar(50) default 'America/Sao_Paulo',
          currency varchar(3) default 'BRL',
          check_in_time time default '14:00',
          check_out_time time default '12:00',
          total_rooms integer default 0,
          star_rating integer,
          amenities text default '[]',
          settings text default '{}',
          is_active boolean default true,
          created_at timestamp default now(),
          updated_at timestamp default now()
        )
      `);
      await pool.query(`
        create table if not exists property_users (
          id serial primary key,
          property_id integer references properties(id) on delete cascade,
          user_id integer not null,
          role varchar(30) default 'staff',
          permissions text default '[]',
          invited_by integer,
          invited_at timestamp,
          accepted_at timestamp,
          is_active boolean default true,
          created_at timestamp default now(),
          updated_at timestamp default now(),
          unique(property_id, user_id)
        )
      `);
      for (const column of [
        'slug varchar(100)',
        "type varchar(50) default 'hotel'",
        'description text',
        'address_street varchar(255)',
        'address_city varchar(100)',
        'address_state varchar(50)',
        'address_zip varchar(20)',
        "address_country varchar(50) default 'Brasil'",
        'phone varchar(50)',
        'email varchar(255)',
        'website varchar(255)',
        'logo_url text',
        "timezone varchar(50) default 'America/Sao_Paulo'",
        "currency varchar(3) default 'BRL'",
        "check_in_time time default '14:00'",
        "check_out_time time default '12:00'",
        'total_rooms integer default 0',
        'star_rating integer',
        "amenities text default '[]'",
        "settings text default '{}'",
        'is_active boolean default true',
        'created_at timestamp default now()',
        'updated_at timestamp default now()',
      ]) {
        await pool.query(`alter table if exists properties add column if not exists ${column}`);
      }
      for (const column of [
        'property_id integer',
        "role varchar(30) default 'staff'",
        "permissions text default '[]'",
        'invited_by integer',
        'invited_at timestamp',
        'accepted_at timestamp',
        'is_active boolean default true',
        'created_at timestamp default now()',
        'updated_at timestamp default now()',
      ]) {
        await pool.query(`alter table if exists property_users add column if not exists ${column}`);
      }

      const countResult = await pool.query(`select count(*)::int as count from properties`);
      if (toNumber(countResult.rows[0]?.count) === 0) {
        await this.seedDefaultProperty();
      }

      this.useFallback = false;
      return { fallback: false };
    } catch {
      this.useFallback = true;
      this.seedDefaultPropertyInMemory();
      return { fallback: true };
    }
  }

  private propertyFromRow(row: any): Property {
    return {
      id: toNumber(row.id),
      owner_id: toNumber(row.owner_id),
      name: String(row.name || 'Propriedade'),
      slug: row.slug || undefined,
      type: row.type || 'hotel',
      description: row.description || undefined,
      address_street: row.address_street || undefined,
      address_city: row.address_city || undefined,
      address_state: row.address_state || undefined,
      address_zip: row.address_zip || undefined,
      address_country: row.address_country || 'Brasil',
      phone: row.phone || undefined,
      email: row.email || undefined,
      website: row.website || undefined,
      logo_url: row.logo_url || undefined,
      timezone: row.timezone || 'America/Sao_Paulo',
      currency: row.currency || 'BRL',
      check_in_time: row.check_in_time || undefined,
      check_out_time: row.check_out_time || undefined,
      total_rooms: toNumber(row.total_rooms),
      star_rating: row.star_rating !== null && row.star_rating !== undefined ? toNumber(row.star_rating) : undefined,
      amenities: Array.isArray(row.amenities) ? row.amenities : JSON.parse(row.amenities || '[]'),
      settings: typeof row.settings === 'object' && row.settings !== null ? row.settings : JSON.parse(row.settings || '{}'),
      is_active: row.is_active !== false,
      created_at: row.created_at ? new Date(row.created_at).toISOString() : nowIso(),
      updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : nowIso(),
    };
  }

  private propertyUserFromRow(row: any): PropertyUser {
    return {
      id: toNumber(row.id),
      property_id: toNumber(row.property_id),
      user_id: toNumber(row.user_id),
      role: row.role || 'staff',
      permissions: Array.isArray(row.permissions) ? row.permissions : JSON.parse(row.permissions || '[]'),
      invited_by: row.invited_by !== null && row.invited_by !== undefined ? toNumber(row.invited_by) : undefined,
      invited_at: row.invited_at || undefined,
      accepted_at: row.accepted_at || undefined,
      is_active: row.is_active !== false,
      created_at: row.created_at ? new Date(row.created_at).toISOString() : nowIso(),
      updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : nowIso(),
    };
  }

  async createProperty(data: Partial<Property>): Promise<Property> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `insert into properties (
          owner_id, name, slug, type, description, address_street, address_city, address_state,
          address_zip, address_country, phone, email, website, logo_url, timezone, currency,
          check_in_time, check_out_time, total_rooms, star_rating, amenities, settings, is_active
        ) values (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23
        ) returning *`,
        [
          toNumber(data.owner_id, 1),
          String(data.name || 'Propriedade'),
          data.slug || slugify(String(data.name || 'Propriedade')),
          data.type || 'hotel',
          data.description ?? null,
          data.address_street ?? null,
          data.address_city ?? null,
          data.address_state ?? null,
          data.address_zip ?? null,
          data.address_country || 'Brasil',
          data.phone ?? null,
          data.email ?? null,
          data.website ?? null,
          data.logo_url ?? null,
          data.timezone || 'America/Sao_Paulo',
          data.currency || 'BRL',
          data.check_in_time || '14:00',
          data.check_out_time || '12:00',
          toNumber(data.total_rooms, 0),
          data.star_rating ?? null,
          JSON.stringify(data.amenities || []),
          JSON.stringify(data.settings || {}),
          data.is_active ?? true,
        ],
      );
      return this.propertyFromRow(result.rows[0]);
    }

    const property: Property = {
      id: this.nextId.properties++,
      owner_id: toNumber(data.owner_id, 1),
      name: String(data.name || 'Propriedade'),
      slug: data.slug || slugify(String(data.name || 'Propriedade')),
      type: (data.type || 'hotel') as Property['type'],
      description: data.description,
      address_street: data.address_street,
      address_city: data.address_city,
      address_state: data.address_state,
      address_zip: data.address_zip,
      address_country: data.address_country || 'Brasil',
      phone: data.phone,
      email: data.email,
      website: data.website,
      logo_url: data.logo_url,
      timezone: data.timezone || 'America/Sao_Paulo',
      currency: data.currency || 'BRL',
      check_in_time: data.check_in_time || '14:00',
      check_out_time: data.check_out_time || '12:00',
      total_rooms: toNumber(data.total_rooms, 0),
      star_rating: data.star_rating,
      amenities: data.amenities || [],
      settings: data.settings || {},
      is_active: data.is_active ?? true,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    this.properties.set(property.id, property);
    return clone(property);
  }

  async getProperty(id: number): Promise<Property | null> {
    if (this.usesDb()) {
      const result = await this.dbQuery(`select * from properties where id = $1`, [Number(id)]);
      return result.rows[0] ? this.propertyFromRow(result.rows[0]) : null;
    }
    const property = this.properties.get(Number(id));
    return property ? clone(property) : null;
  }

  async updateProperty(id: number, data: Partial<Property>): Promise<Property | null> {
    if (this.usesDb()) {
      const existing = await this.getProperty(id);
      if (!existing) return null;
      const merged = { ...existing, ...data, updated_at: nowIso() } as Property;
      const result = await this.dbQuery(
        `update properties set
          owner_id = $2, name = $3, slug = $4, type = $5, description = $6,
          address_street = $7, address_city = $8, address_state = $9, address_zip = $10,
          address_country = $11, phone = $12, email = $13, website = $14, logo_url = $15,
          timezone = $16, currency = $17, check_in_time = $18, check_out_time = $19,
          total_rooms = $20, star_rating = $21, amenities = $22, settings = $23,
          is_active = $24, updated_at = now()
         where id = $1
         returning *`,
        [
          Number(id),
          merged.owner_id,
          merged.name,
          merged.slug ?? null,
          merged.type,
          merged.description ?? null,
          merged.address_street ?? null,
          merged.address_city ?? null,
          merged.address_state ?? null,
          merged.address_zip ?? null,
          merged.address_country,
          merged.phone ?? null,
          merged.email ?? null,
          merged.website ?? null,
          merged.logo_url ?? null,
          merged.timezone,
          merged.currency,
          merged.check_in_time ?? null,
          merged.check_out_time ?? null,
          merged.total_rooms,
          merged.star_rating ?? null,
          JSON.stringify(merged.amenities || []),
          JSON.stringify(merged.settings || {}),
          merged.is_active,
        ],
      );
      return result.rows[0] ? this.propertyFromRow(result.rows[0]) : null;
    }

    const existing = this.properties.get(Number(id));
    if (!existing) return null;
    const updated = { ...existing, ...data, updated_at: nowIso() } as Property;
    this.properties.set(Number(id), updated);
    return clone(updated);
  }

  async deleteProperty(id: number): Promise<boolean> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `update properties set is_active = false, updated_at = now() where id = $1 returning id`,
        [Number(id)],
      );
      return result.rows.length > 0;
    }
    const existing = this.properties.get(Number(id));
    if (!existing) return false;
    this.properties.set(Number(id), { ...existing, is_active: false, updated_at: nowIso() });
    return true;
  }

  /**
   * C36-ID-06 (D1) / B2 — only ACTIVE property_users links; never invent a global first property.
   * Absence of links ⇒ `[]` (and `getDefaultPropertyForUser` ⇒ `null`). Role always from the link.
   */
  async listPropertiesByUser(userId: number): Promise<Array<Property & { role: string }>> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `select p.*, pu.role as link_role
         from property_users pu
         inner join properties p on p.id = pu.property_id
         where pu.user_id = $1 and pu.is_active = true and p.is_active = true
         order by p.id asc`,
        [Number(userId)],
      );
      return result.rows.map((row) => ({
        ...this.propertyFromRow(row),
        role: String(row.link_role || 'staff'),
      }));
    }

    const result: Array<Property & { role: string }> = [];
    for (const link of this.propertyUsers.values()) {
      if (link.user_id === Number(userId) && link.is_active) {
        const property = this.properties.get(link.property_id);
        if (property && property.is_active) {
          result.push({ ...clone(property), role: link.role } as Property & { role: string });
        }
      }
    }
    return result;
  }

  async getPropertyBySlug(slug: string): Promise<Property | null> {
    if (this.usesDb()) {
      const result = await this.dbQuery(`select * from properties where slug = $1 limit 1`, [slug]);
      return result.rows[0] ? this.propertyFromRow(result.rows[0]) : null;
    }
    const found = Array.from(this.properties.values()).find((property) => property.slug === slug);
    return found ? clone(found) : null;
  }

  async addUserToProperty(propertyId: number, userId: number, role: string): Promise<PropertyUser> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `insert into property_users (property_id, user_id, role, permissions, invited_at, accepted_at, is_active)
         values ($1, $2, $3, '[]', now(), now(), true)
         on conflict (property_id, user_id) do update set
           role = excluded.role,
           is_active = true,
           accepted_at = coalesce(property_users.accepted_at, now()),
           updated_at = now()
         returning *`,
        [Number(propertyId), Number(userId), role],
      );
      return this.propertyUserFromRow(result.rows[0]);
    }

    const existing = Array.from(this.propertyUsers.values()).find(
      (item) => item.property_id === Number(propertyId) && item.user_id === Number(userId),
    );
    const record: PropertyUser = existing || {
      id: this.nextId.propertyUsers++,
      property_id: Number(propertyId),
      user_id: Number(userId),
      role: role as PropertyUser['role'],
      permissions: [],
      invited_at: nowIso(),
      accepted_at: nowIso(),
      is_active: true,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    record.role = role as PropertyUser['role'];
    record.is_active = true;
    record.accepted_at = record.accepted_at || nowIso();
    record.updated_at = nowIso();
    this.propertyUsers.set(record.id, record);
    return clone(record);
  }

  async removeUserFromProperty(propertyId: number, userId: number): Promise<boolean> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `update property_users set is_active = false, updated_at = now()
         where property_id = $1 and user_id = $2 and is_active = true
         returning id`,
        [Number(propertyId), Number(userId)],
      );
      return result.rows.length > 0;
    }
    const found = Array.from(this.propertyUsers.values()).find(
      (item) => item.property_id === Number(propertyId) && item.user_id === Number(userId),
    );
    if (!found) return false;
    this.propertyUsers.set(found.id, { ...found, is_active: false, updated_at: nowIso() });
    return true;
  }

  async updateUserRole(propertyId: number, userId: number, role: string): Promise<PropertyUser | null> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `update property_users set role = $3, updated_at = now()
         where property_id = $1 and user_id = $2 and is_active = true
         returning *`,
        [Number(propertyId), Number(userId), role],
      );
      return result.rows[0] ? this.propertyUserFromRow(result.rows[0]) : null;
    }
    const found = Array.from(this.propertyUsers.values()).find(
      (item) => item.property_id === Number(propertyId) && item.user_id === Number(userId),
    );
    if (!found) return null;
    const updated = { ...found, role: role as PropertyUser['role'], updated_at: nowIso() };
    this.propertyUsers.set(found.id, updated);
    return clone(updated);
  }

  async listPropertyUsers(propertyId: number): Promise<PropertyUser[]> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `select * from property_users where property_id = $1 and is_active = true order by id asc`,
        [Number(propertyId)],
      );
      return result.rows.map((row) => this.propertyUserFromRow(row));
    }
    return Array.from(this.propertyUsers.values())
      .filter((item) => item.property_id === Number(propertyId) && item.is_active)
      .map((item) => clone(item));
  }

  async getUserAccess(propertyId: number, userId: number): Promise<PropertyUser | null> {
    if (this.usesDb()) {
      const result = await this.dbQuery(
        `select * from property_users
         where property_id = $1 and user_id = $2 and is_active = true
         limit 1`,
        [Number(propertyId), Number(userId)],
      );
      return result.rows[0] ? this.propertyUserFromRow(result.rows[0]) : null;
    }
    const found = Array.from(this.propertyUsers.values()).find(
      (item) =>
        item.property_id === Number(propertyId) && item.user_id === Number(userId) && item.is_active,
    );
    return found ? clone(found) : null;
  }

  async getUserProperties(userId: number): Promise<Array<Property & { role: string }>> {
    return this.listPropertiesByUser(userId);
  }

  /**
   * C36-ID-05 (D3) — nullable contract. No fabricated property `1`.
   */
  async getDefaultPropertyForUser(userId: number): Promise<number | null> {
    const properties = await this.listPropertiesByUser(userId);
    return properties[0]?.id ?? null;
  }

  async validateUserAccess(propertyId: number, userId: number): Promise<boolean> {
    return Boolean(await this.getUserAccess(propertyId, userId));
  }

  async getPropertyStats(propertyId: number): Promise<any> {
    const property = await this.getProperty(propertyId);
    const users = await this.listPropertyUsers(propertyId);
    return {
      property,
      total_users: users.length,
      active_users: users.filter((user) => user.is_active).length,
      total_rooms: property?.total_rooms || 0,
    };
  }

  async getConsolidatedStats(userId: number): Promise<any> {
    const properties = await this.listPropertiesByUser(userId);
    return {
      total_properties: properties.length,
      active_properties: properties.filter((property) => property.is_active).length,
      total_rooms: properties.reduce((sum, property) => sum + Number(property.total_rooms || 0), 0),
    };
  }

  private async seedDefaultProperty() {
    if (!pool) return this.seedDefaultPropertyInMemory();
    const result = await pool.query(
      `insert into properties (owner_id, name, slug, type, address_city, address_state, address_country, timezone, currency, total_rooms, is_active)
       values (1, 'Propriedade Principal', 'propriedade-principal', 'hotel', 'São Paulo', 'SP', 'Brasil', 'America/Sao_Paulo', 'BRL', 50, true)
       returning *`,
    );
    const property = this.propertyFromRow(result.rows[0]);
    await pool.query(
      `insert into property_users (property_id, user_id, role, accepted_at, is_active)
       values ($1, 1, 'owner', now(), true)`,
      [property.id],
    );
  }

  private seedDefaultPropertyInMemory() {
    if (this.properties.size) return;
    const property: Property = {
      id: 1,
      owner_id: 1,
      name: 'Propriedade Principal',
      slug: 'propriedade-principal',
      type: 'hotel',
      address_country: 'Brasil',
      address_city: 'São Paulo',
      address_state: 'SP',
      timezone: 'America/Sao_Paulo',
      currency: 'BRL',
      total_rooms: 50,
      is_active: true,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    this.properties.set(1, property);
    this.nextId.properties = 2;
    const link: PropertyUser = {
      id: 1,
      property_id: 1,
      user_id: 1,
      role: 'owner',
      permissions: [],
      accepted_at: nowIso(),
      is_active: true,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    this.propertyUsers.set(1, link);
    this.nextId.propertyUsers = 2;
  }
}

export const propertyRepository = new PropertyRepository();
