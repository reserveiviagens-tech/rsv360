import { Pool } from 'pg';
import {
  propertyRepository,
  PropertyRepository,
} from '../../multi-property/db/property.repository';

const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;

export type CustomerTenantRelationship = {
  id: number;
  customer_id: number;
  property_id: number;
  enterprise_id: number;
  relationship_status: 'active' | 'inactive' | 'churned';
  source?: string;
  metadata: Record<string, unknown>;
  revoked_at?: string;
  created_at: string;
  updated_at: string;
};

function nowIso() {
  return new Date().toISOString();
}

function usesSql(): boolean {
  return (
    pool !== null &&
    process.env.NODE_ENV !== 'test' &&
    process.env.MULTI_PROPERTY_USE_DB === 'true'
  );
}

function rowToRelationship(row: Record<string, unknown>): CustomerTenantRelationship {
  return {
    id: Number(row.id),
    customer_id: Number(row.customer_id),
    property_id: Number(row.property_id),
    enterprise_id: Number(row.enterprise_id),
    relationship_status: (row.relationship_status as CustomerTenantRelationship['relationship_status']) || 'active',
    source: row.source ? String(row.source) : undefined,
    metadata:
      typeof row.metadata === 'object' && row.metadata !== null
        ? (row.metadata as Record<string, unknown>)
        : JSON.parse(String(row.metadata || '{}')),
    revoked_at: row.revoked_at ? new Date(String(row.revoked_at)).toISOString() : undefined,
    created_at: row.created_at ? new Date(String(row.created_at)).toISOString() : nowIso(),
    updated_at: row.updated_at ? new Date(String(row.updated_at)).toISOString() : nowIso(),
  };
}

/** ADR-003 — commercial relationship only; never used for operator authz. */
export class CustomerRelationshipRepository {
  constructor(private readonly properties: PropertyRepository = propertyRepository) {}

  private fallback = new Map<number, CustomerTenantRelationship>();
  private nextId = 1;

  private activeWhereSql = `relationship_status = 'active' AND revoked_at IS NULL`;

  async resolveEnterpriseForProperty(propertyId: number): Promise<number | null> {
    const property = await this.properties.getProperty(propertyId);
    const enterpriseId = property?.enterprise_id;
    return enterpriseId != null && Number(enterpriseId) > 0 ? Number(enterpriseId) : null;
  }

  async upsertRelationship(input: {
    customer_id: number;
    property_id: number;
    source?: string;
    metadata?: Record<string, unknown>;
  }): Promise<CustomerTenantRelationship | null> {
    const customerId = Number(input.customer_id);
    const propertyId = Number(input.property_id);
    const enterpriseId = await this.resolveEnterpriseForProperty(propertyId);
    if (enterpriseId == null) {
      return null;
    }

    if (usesSql()) {
      const result = await pool!.query(
        `INSERT INTO customer_tenant_relationships (
          customer_id, property_id, enterprise_id, relationship_status, source, metadata, revoked_at, updated_at
        ) VALUES ($1, $2, $3, 'active', $4, $5::jsonb, NULL, now())
        ON CONFLICT (customer_id, property_id) DO UPDATE SET
          enterprise_id = EXCLUDED.enterprise_id,
          relationship_status = 'active',
          source = COALESCE(EXCLUDED.source, customer_tenant_relationships.source),
          metadata = EXCLUDED.metadata,
          revoked_at = NULL,
          updated_at = now()
        RETURNING *`,
        [
          customerId,
          propertyId,
          enterpriseId,
          input.source ?? null,
          JSON.stringify(input.metadata || {}),
        ],
      );
      return rowToRelationship(result.rows[0]);
    }

    const existing = Array.from(this.fallback.values()).find(
      (row) => row.customer_id === customerId && row.property_id === propertyId,
    );
    const record: CustomerTenantRelationship = existing || {
      id: this.nextId++,
      customer_id: customerId,
      property_id: propertyId,
      enterprise_id: enterpriseId,
      relationship_status: 'active',
      source: input.source,
      metadata: input.metadata || {},
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    record.enterprise_id = enterpriseId;
    record.relationship_status = 'active';
    record.revoked_at = undefined;
    record.updated_at = nowIso();
    this.fallback.set(record.id, record);
    return { ...record };
  }

  async getRelationship(customerId: number, propertyId: number): Promise<CustomerTenantRelationship | null> {
    if (usesSql()) {
      const result = await pool!.query(
        `SELECT * FROM customer_tenant_relationships
         WHERE customer_id = $1 AND property_id = $2 AND ${this.activeWhereSql}
         LIMIT 1`,
        [Number(customerId), Number(propertyId)],
      );
      return result.rows[0] ? rowToRelationship(result.rows[0]) : null;
    }
    const found = Array.from(this.fallback.values()).find(
      (row) =>
        row.customer_id === Number(customerId) &&
        row.property_id === Number(propertyId) &&
        row.relationship_status === 'active',
    );
    return found ? { ...found } : null;
  }

  async listByProperty(propertyId: number): Promise<CustomerTenantRelationship[]> {
    if (usesSql()) {
      const result = await pool!.query(
        `SELECT * FROM customer_tenant_relationships WHERE property_id = $1 AND ${this.activeWhereSql} ORDER BY id`,
        [Number(propertyId)],
      );
      return result.rows.map((row) => rowToRelationship(row));
    }
    return Array.from(this.fallback.values())
      .filter((row) => row.property_id === Number(propertyId) && row.relationship_status === 'active')
      .map((row) => ({ ...row }));
  }
}

export const customerRelationshipRepository = new CustomerRelationshipRepository();