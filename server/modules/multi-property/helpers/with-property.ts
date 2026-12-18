/**
 * C2 — property helpers are fail-closed.
 * Missing/invalid propertyId never returns an unscoped query or the full list.
 * Null/undefined property_id on a row is NOT global.
 */

export class PropertyContextRequiredError extends Error {
  readonly code = 'PROPERTY_CONTEXT_REQUIRED';

  constructor() {
    super('Nenhuma propriedade no contexto');
    this.name = 'PropertyContextRequiredError';
  }
}

function requirePropertyId(propertyId: number | undefined): number {
  const parsed = Number(propertyId);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new PropertyContextRequiredError();
  }
  return parsed;
}

function matchesPropertyId(rowPropertyId: unknown, filterPropertyId: number): boolean {
  if (rowPropertyId === undefined || rowPropertyId === null || rowPropertyId === '') return false;
  return Number(rowPropertyId) === Number(filterPropertyId);
}

export function withPropertyFilter(query: { where: (column: string, value: number) => unknown }, propertyId: number | undefined) {
  return query.where('property_id', requirePropertyId(propertyId));
}

export function injectPropertyId<T extends Record<string, unknown>>(data: T, propertyId: number | undefined): T & { property_id: number } {
  return { ...data, property_id: requirePropertyId(propertyId) };
}

export function filterByProperty<T extends { property_id?: number }>(items: T[], propertyId: number | undefined): T[] {
  const id = requirePropertyId(propertyId);
  return items.filter((item) => matchesPropertyId(item.property_id, id));
}
