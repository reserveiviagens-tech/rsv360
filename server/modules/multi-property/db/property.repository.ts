import { Pool } from 'pg';
import type { EnterpriseUser, Property, PropertyUser } from './schema';

const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;

/** Active membership per Drizzle 0070 (property_users). */
const ACTIVE_MEMBERSHIP_WHERE = `is_active = true AND revoked_at IS NULL`;
const ACTIVE_ENTERPRISE_MEMBERSHIP_WHERE = `status = 'active' AND revoked_at IS NULL`;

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

function parsePermissions(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export class PropertyRepository {
  private useFallback = false;
  private properties = new Map<number, Property>();
  private propertyUsers = new Map<number, PropertyUser>();
  private enterpriseUsers = new Map<number, EnterpriseUser>();
  private nextId = { properties: 1, propertyUsers: 1, enterpriseUsers: 1 };

  private usesSql(): boolean {
    return !this.useFallback && pool !== null;
  }

  async init() {
    try {
      if (!pool || process.env.NODE_ENV === 'test' || process.env.MULTI_PROPERTY_USE_DB !== 'true') {
        this.useFallback = true;
        this.seedDefaultPropertyInMemory();
        return { fallback: true };
      }

      // Membership DDL is versioned in Drizzle 0070 — do not create membership tables at runtime.
      await pool.query(`SELECT 1 FROM property_users LIMIT 0`);
      await pool.query(`SELECT 1 FROM enterprise_users LIMIT 0`);

      const countResult = await pool.query(`select count(*)::int as count from properties`);
      if (toNumber(countResult.rows[0]?.count) === 0) {
        await this.seedDefaultProperty();
      }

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
      enterprise_id:
        row.enterprise_id !== null && row.enterprise_id !== undefined ? toNumber(row.enterprise_id) : undefined,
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
      settings: typeof row.settings === 'object' ? row.settings : JSON.parse(row.settings || '{}'),
      is_active: row.is_active !== false,
      created_at: row.created_at ? new Date(row.created_at).toISOString() : nowIso(),
      updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : nowIso(),
    };
  }

  private enterpriseUserFromRow(row: any): EnterpriseUser {
    return {
      id: toNumber(row.id),
      user_id: toNumber(row.user_id),
      enterprise_id: toNumber(row.enterprise_id),
      role: row.role || 'viewer',
      status: row.status || 'active',
      invited_by: row.invited_by !== null && row.invited_by !== undefined ? toNumber(row.invited_by) : undefined,
      revoked_at: row.revoked_at || undefined,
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
      permissions: parsePermissions(row.permissions),
      invited_by: row.invited_by !== null && row.invited_by !== undefined ? toNumber(row.invited_by) : undefined,
      invited_at: row.invited_at || undefined,
      accepted_at: row.accepted_at || undefined,
      is_active: row.is_active !== false,
      created_at: row.created_at ? new Date(row.created_at).toISOString() : nowIso(),
      updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : nowIso(),
    };
  }

  async createProperty(data: Partial<Property>): Promise<Property> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `INSERT INTO properties (owner_id, name, slug, type, address_city, address_state, address_country, timezone, currency, total_rooms, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          toNumber(data.owner_id, 1),
          String(data.name || 'Propriedade'),
          data.slug || slugify(String(data.name || 'Propriedade')),
          data.type || 'hotel',
          data.address_city ?? null,
          data.address_state ?? null,
          data.address_country || 'Brasil',
          data.timezone || 'America/Sao_Paulo',
          data.currency || 'BRL',
          toNumber(data.total_rooms, 0),
          data.is_active ?? true,
        ],
      );
      return clone(this.propertyFromRow(result.rows[0]));
    }

    const property: Property = {
      id: this.nextId.properties++,
      owner_id: toNumber(data.owner_id, 1),
      enterprise_id:
        data.enterprise_id !== undefined && data.enterprise_id !== null ? toNumber(data.enterprise_id) : undefined,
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
    if (this.usesSql()) {
      const result = await pool!.query(`SELECT * FROM properties WHERE id = $1`, [Number(id)]);
      return result.rows[0] ? clone(this.propertyFromRow(result.rows[0])) : null;
    }
    const property = this.properties.get(Number(id));
    return property ? clone(property) : null;
  }

  async updateProperty(id: number, data: Partial<Property>): Promise<Property | null> {
    if (this.usesSql()) {
      const existing = await this.getProperty(id);
      if (!existing) return null;
      const merged = { ...existing, ...data };
      const result = await pool!.query(
        `UPDATE properties SET name = $2, slug = $3, type = $4, is_active = $5, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [Number(id), merged.name, merged.slug ?? null, merged.type, merged.is_active],
      );
      return result.rows[0] ? clone(this.propertyFromRow(result.rows[0])) : null;
    }
    const existingMem = this.properties.get(Number(id));
    if (!existingMem) return null;
    const updated = { ...existingMem, ...data, updated_at: nowIso() } as Property;
    this.properties.set(Number(id), updated);
    return clone(updated);
  }

  async deleteProperty(id: number): Promise<boolean> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `UPDATE properties SET is_active = false, updated_at = now() WHERE id = $1 AND is_active = true RETURNING id`,
        [Number(id)],
      );
      return result.rowCount !== null && result.rowCount > 0;
    }
    const existing = this.properties.get(Number(id));
    if (!existing) return false;
    this.properties.set(Number(id), { ...existing, is_active: false, updated_at: nowIso() });
    return true;
  }

  async listPropertiesByUser(userId: number): Promise<Array<Property & { role: string }>> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `SELECT p.*, pu.role AS membership_role
         FROM property_users pu
         INNER JOIN properties p ON p.id = pu.property_id
         WHERE pu.user_id = $1 AND pu.is_active = true AND pu.revoked_at IS NULL AND p.is_active = true
         ORDER BY p.id ASC`,
        [Number(userId)],
      );
      return result.rows.map((row) => {
        const { membership_role, ...propertyRow } = row;
        return {
          ...this.propertyFromRow(propertyRow),
          role: String(membership_role || row.role || 'staff'),
        };
      });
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
    if (this.usesSql()) {
      const result = await pool!.query(`SELECT * FROM properties WHERE slug = $1 AND is_active = true LIMIT 1`, [slug]);
      return result.rows[0] ? clone(this.propertyFromRow(result.rows[0])) : null;
    }
    const found = Array.from(this.properties.values()).find((property) => property.slug === slug);
    return found ? clone(found) : null;
  }

  async addUserToProperty(propertyId: number, userId: number, role: string): Promise<PropertyUser> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `INSERT INTO property_users (property_id, user_id, role, permissions, invited_at, accepted_at, is_active, revoked_at, updated_at)
         VALUES ($1, $2, $3, '[]'::jsonb, now(), now(), true, NULL, now())
         ON CONFLICT (property_id, user_id) DO UPDATE SET
           role = EXCLUDED.role,
           is_active = true,
           revoked_at = NULL,
           accepted_at = COALESCE(property_users.accepted_at, now()),
           updated_at = now()
         RETURNING *`,
        [Number(propertyId), Number(userId), role],
      );
      return clone(this.propertyUserFromRow(result.rows[0]));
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
    if (this.usesSql()) {
      const result = await pool!.query(
        `UPDATE property_users SET is_active = false, revoked_at = now(), updated_at = now()
         WHERE property_id = $1 AND user_id = $2 AND ${ACTIVE_MEMBERSHIP_WHERE}
         RETURNING id`,
        [Number(propertyId), Number(userId)],
      );
      return result.rowCount !== null && result.rowCount > 0;
    }
    const found = Array.from(this.propertyUsers.values()).find(
      (item) => item.property_id === Number(propertyId) && item.user_id === Number(userId),
    );
    if (!found) return false;
    this.propertyUsers.set(found.id, { ...found, is_active: false, updated_at: nowIso() });
    return true;
  }

  async updateUserRole(propertyId: number, userId: number, role: string): Promise<PropertyUser | null> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `UPDATE property_users SET role = $3, updated_at = now()
         WHERE property_id = $1 AND user_id = $2 AND ${ACTIVE_MEMBERSHIP_WHERE}
         RETURNING *`,
        [Number(propertyId), Number(userId), role],
      );
      return result.rows[0] ? clone(this.propertyUserFromRow(result.rows[0])) : null;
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
    if (this.usesSql()) {
      const result = await pool!.query(
        `SELECT * FROM property_users WHERE property_id = $1 AND ${ACTIVE_MEMBERSHIP_WHERE} ORDER BY id`,
        [Number(propertyId)],
      );
      return result.rows.map((row) => clone(this.propertyUserFromRow(row)));
    }
    return Array.from(this.propertyUsers.values())
      .filter((item) => item.property_id === Number(propertyId) && item.is_active)
      .map((item) => clone(item));
  }

  async getUserAccess(propertyId: number, userId: number): Promise<PropertyUser | null> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `SELECT * FROM property_users WHERE property_id = $1 AND user_id = $2 AND ${ACTIVE_MEMBERSHIP_WHERE} LIMIT 1`,
        [Number(propertyId), Number(userId)],
      );
      return result.rows[0] ? clone(this.propertyUserFromRow(result.rows[0])) : null;
    }
    const found = Array.from(this.propertyUsers.values()).find(
      (item) => item.property_id === Number(propertyId) && item.user_id === Number(userId) && item.is_active,
    );
    return found ? clone(found) : null;
  }

  async getUserProperties(userId: number): Promise<Array<Property & { role: string }>> {
    return this.listPropertiesByUser(userId);
  }

  async getDefaultPropertyForUser(userId: number): Promise<number | null> {
    const properties = await this.listPropertiesByUser(userId);
    return properties[0]?.id ?? null;
  }

  async getEnterpriseUserAccess(userId: number, enterpriseId: number): Promise<EnterpriseUser | null> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `SELECT * FROM enterprise_users WHERE user_id = $1 AND enterprise_id = $2 AND ${ACTIVE_ENTERPRISE_MEMBERSHIP_WHERE} LIMIT 1`,
        [Number(userId), Number(enterpriseId)],
      );
      return result.rows[0] ? clone(this.enterpriseUserFromRow(result.rows[0])) : null;
    }
    const found = Array.from(this.enterpriseUsers.values()).find(
      (item) =>
        item.user_id === Number(userId) &&
        item.enterprise_id === Number(enterpriseId) &&
        item.status === 'active',
    );
    return found ? clone(found) : null;
  }

  async validateEnterpriseAccess(userId: number, enterpriseId: number): Promise<boolean> {
    return Boolean(await this.getEnterpriseUserAccess(userId, enterpriseId));
  }

  async listEnterpriseIdsForUser(userId: number): Promise<number[]> {
    if (this.usesSql()) {
      const result = await pool!.query(
        `SELECT enterprise_id FROM enterprise_users WHERE user_id = $1 AND ${ACTIVE_ENTERPRISE_MEMBERSHIP_WHERE} ORDER BY enterprise_id`,
        [Number(userId)],
      );
      return result.rows.map((row) => toNumber(row.enterprise_id)).filter((id) => id > 0);
    }
    return Array.from(this.enterpriseUsers.values())
      .filter((item) => item.user_id === Number(userId) && item.status === 'active')
      .map((item) => item.enterprise_id);
  }

  async validateUserAccess(propertyId: number, userId: number): Promise<boolean> {
    if (await this.getUserAccess(propertyId, userId)) {
      return true;
    }
    const property = await this.getProperty(propertyId);
    const enterpriseId = property?.enterprise_id;
    if (enterpriseId != null && Number(enterpriseId) > 0) {
      return this.validateEnterpriseAccess(userId, Number(enterpriseId));
    }
    return false;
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
       values ($1, 1, 'owner', now(), true)
       on conflict (property_id, user_id) do nothing`,
      [property.id],
    );
  }

  private seedDefaultPropertyInMemory() {
    if (this.properties.size) return;
    const property: Property = {
      id: 1,
      owner_id: 1,
      enterprise_id: 1,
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
    const enterpriseLink: EnterpriseUser = {
      id: 1,
      user_id: 1,
      enterprise_id: 1,
      role: 'owner',
      status: 'active',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    this.enterpriseUsers.set(1, enterpriseLink);
    this.nextId.enterpriseUsers = 2;
  }
}

export const propertyRepository = new PropertyRepository();