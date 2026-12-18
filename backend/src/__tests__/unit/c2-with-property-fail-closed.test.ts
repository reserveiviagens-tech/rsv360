/**
 * C2 — with-property helpers fail closed.
 * Null property_id is not global. Missing tenant never returns the full set.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  PropertyContextRequiredError,
  filterByProperty,
  injectPropertyId,
  withPropertyFilter,
} from '../../../../server/modules/multi-property/helpers/with-property';

const HELPER_SRC = join(__dirname, '../../../../server/modules/multi-property/helpers/with-property.ts');

describe('C2 — filterByProperty', () => {
  const rows = [
    { id: 1, property_id: 5 },
    { id: 2, property_id: 9 },
    { id: 3 },
  ];

  it('property 5 não devolve 9 nem item sem property_id', () => {
    expect(filterByProperty(rows, 5).map((r) => r.id)).toEqual([1]);
  });

  it('sem propertyId lança PROPERTY_CONTEXT_REQUIRED e não devolve a lista inteira', () => {
    expect(() => filterByProperty(rows, undefined)).toThrow(PropertyContextRequiredError);
    try {
      filterByProperty(rows, undefined);
    } catch (error) {
      expect(error).toBeInstanceOf(PropertyContextRequiredError);
      if (error instanceof PropertyContextRequiredError) {
        expect(error.code).toBe('PROPERTY_CONTEXT_REQUIRED');
      }
    }
  });
});

describe('C2 — withPropertyFilter / injectPropertyId', () => {
  it('withPropertyFilter exige propertyId e aplica where estrito', () => {
    const calls: Array<[string, number]> = [];
    const query = {
      where(column: string, value: number) {
        calls.push([column, value]);
        return this;
      },
    };
    withPropertyFilter(query, 5);
    expect(calls).toEqual([['property_id', 5]]);
    expect(() => withPropertyFilter(query, undefined)).toThrow(PropertyContextRequiredError);
  });

  it('injectPropertyId sobrescreve property_id do payload', () => {
    expect(injectPropertyId({ name: 'x', property_id: 9 }, 5)).toEqual({ name: 'x', property_id: 5 });
    expect(() => injectPropertyId({ name: 'x' }, undefined)).toThrow(PropertyContextRequiredError);
  });
});

describe('C2 — static contract', () => {
  it('não trata property_id ausente como global', () => {
    const src = readFileSync(HELPER_SRC, 'utf8');
    expect(src).toMatch(/\bC2\b/);
    expect(src).not.toMatch(/!item\.property_id \|\|/);
    expect(src).not.toMatch(/if \(!propertyId\) return items/);
    expect(src).not.toMatch(/if \(propertyId\) \{\s*return query\.where/);
  });
});
