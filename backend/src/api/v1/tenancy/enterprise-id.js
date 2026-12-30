/**
 * Canonical PG5 tenant id format: ent_<positive integer>, no leading zeros.
 */

const ENT_ID_RE = /^ent_([1-9][0-9]*)$/;

function parseEntId(entId) {
  if (entId == null || typeof entId !== 'string') {
    return { ok: false, error: 'invalid_format' };
  }
  const trimmed = entId.trim();
  const match = ENT_ID_RE.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'invalid_format' };
  }
  const pk = Number(match[1]);
  if (!Number.isSafeInteger(pk) || pk < 1) {
    return { ok: false, error: 'invalid_format' };
  }
  return { ok: true, enterprisePk: pk, canonical: `ent_${pk}` };
}

function formatEntId(enterprisePk) {
  const n = Number(enterprisePk);
  if (!Number.isSafeInteger(n) || n < 1) {
    return null;
  }
  return `ent_${n}`;
}

module.exports = { parseEntId, formatEntId, ENT_ID_RE };