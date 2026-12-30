import { parseEntId, formatEntId } from '../../api/v1/tenancy/enterprise-id';

describe('enterprise-id', () => {
  it('parses canonical ent_* ids', () => {
    expect(parseEntId('ent_1')).toEqual({
      ok: true,
      enterprisePk: 1,
      canonical: 'ent_1',
    });
    expect(parseEntId('ent_42')).toEqual({
      ok: true,
      enterprisePk: 42,
      canonical: 'ent_42',
    });
  });

  it('rejects invalid formats', () => {
    for (const bad of ['ent_0', 'ent_01', 'ent_abc', '', '1', 'ent_']) {
      expect(parseEntId(bad).ok).toBe(false);
    }
  });

  it('formats positive integer pks', () => {
    expect(formatEntId(7)).toBe('ent_7');
    expect(formatEntId(0)).toBeNull();
  });
});