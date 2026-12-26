import type { PropertyRepository } from '../db/property.repository';

export type AuthorizedContext = {
  userId: number;
  propertyId?: number;
  propertyRole?: string;
  enterpriseId?: number;
  enterpriseRole?: string;
  correlationId: string;
};

export type ResolveAuthorizedContextInput = {
  userId: number;
  requestedPropertyId?: number;
  correlationId?: string;
};

function newCorrelationId(headerValue?: string | string[]): string {
  const fromHeader = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof fromHeader === 'string' && fromHeader.trim().length >= 8) {
    return fromHeader.trim().slice(0, 128);
  }
  return `pg5-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * ADR-004 — resolve server-side context after JWT; hints are validated against SQL membership.
 */
export async function resolveAuthorizedContext(
  repo: PropertyRepository,
  input: ResolveAuthorizedContextInput,
): Promise<AuthorizedContext | null> {
  const userId = Number(input.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  const correlationId = newCorrelationId(input.correlationId);

  if (input.requestedPropertyId != null) {
    const propertyId = Number(input.requestedPropertyId);
    if (!Number.isInteger(propertyId) || propertyId <= 0) {
      return null;
    }

    const hasAccess = await repo.validateUserAccess(propertyId, userId);
    if (!hasAccess) {
      return null;
    }

    const propertyAccess = await repo.getUserAccess(propertyId, userId);
    const property = await repo.getProperty(propertyId);
    const enterpriseId =
      property?.enterprise_id != null && Number(property.enterprise_id) > 0
        ? Number(property.enterprise_id)
        : undefined;
    const enterpriseAccess =
      enterpriseId != null ? await repo.getEnterpriseUserAccess(userId, enterpriseId) : null;

    return {
      userId,
      propertyId,
      propertyRole: propertyAccess?.role,
      enterpriseId,
      enterpriseRole: enterpriseAccess?.role,
      correlationId,
    };
  }

  const defaultPropertyId = await repo.getDefaultPropertyForUser(userId);
  if (defaultPropertyId == null) {
    return { userId, correlationId };
  }

  const propertyAccess = await repo.getUserAccess(defaultPropertyId, userId);
  const property = await repo.getProperty(defaultPropertyId);
  const enterpriseId =
    property?.enterprise_id != null && Number(property.enterprise_id) > 0
      ? Number(property.enterprise_id)
      : undefined;
  const enterpriseAccess =
    enterpriseId != null ? await repo.getEnterpriseUserAccess(userId, enterpriseId) : null;

  return {
    userId,
    propertyId: defaultPropertyId,
    propertyRole: propertyAccess?.role,
    enterpriseId,
    enterpriseRole: enterpriseAccess?.role,
    correlationId,
  };
}