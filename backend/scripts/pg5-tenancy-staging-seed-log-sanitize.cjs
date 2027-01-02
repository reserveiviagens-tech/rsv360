/**
 * Safe logging helpers for PG5 tenancy staging seed (CodeQL log-injection).
 * Only allowlisted scalar values reach log sinks; arbitrary DB/metadata strings are rejected.
 */

/** @type {ReadonlySet<string>} */
const PG5_SEED_LOG_USER_ROLES = new Set([
  'admin',
  'anfitriao',
  'corretor',
  'manager',
  'operator',
  'owner',
  'pricing_manager',
  'staff',
  'user',
  'viewer',
]);

/** @type {ReadonlySet<string>} */
const PG5_SEED_ENTERPRISE_FIXTURES = new Set(['ENT-A', 'ENT-B']);

/** @type {ReadonlySet<string>} */
const PG5_SEED_PROPERTY_FIXTURES = new Set(['PROP-A1', 'PROP-B1']);

const CONTROL_OR_NEWLINE = /[\r\n\u2028\u2029\u0000-\u001f\u007f-\u009f]/;

/**
 * @param {unknown} raw
 * @returns {string}
 */
function sanitizeUserRoleForLog(raw) {
  const rawStr = String(raw ?? '');
  if (CONTROL_OR_NEWLINE.test(rawStr)) return 'invalid_control_chars';
  const normalized = rawStr.trim().toLowerCase();
  if (!normalized) return 'empty';
  if (!/^[a-z][a-z0-9_]{0,48}$/.test(normalized)) return 'invalid_format';
  if (!PG5_SEED_LOG_USER_ROLES.has(normalized)) return 'unknown_role';
  return normalized;
}

/**
 * @param {unknown} raw
 * @returns {string | null}
 */
function sanitizeEnterpriseFixtureForLog(raw) {
  const rawStr = String(raw ?? '');
  if (CONTROL_OR_NEWLINE.test(rawStr)) return null;
  const s = rawStr.trim();
  if (!PG5_SEED_ENTERPRISE_FIXTURES.has(s)) return null;
  return s;
}

/**
 * @param {unknown} raw
 * @returns {string | null}
 */
function sanitizePropertyFixtureForLog(raw) {
  if (raw == null || raw === '') return null;
  const rawStr = String(raw);
  if (CONTROL_OR_NEWLINE.test(rawStr)) return null;
  const s = rawStr.trim();
  if (!PG5_SEED_PROPERTY_FIXTURES.has(s)) return null;
  return s;
}

/**
 * @param {unknown} raw
 * @returns {number | null}
 */
function safeDbIdForLog(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return null;
  return n;
}

module.exports = {
  PG5_SEED_LOG_USER_ROLES,
  PG5_SEED_ENTERPRISE_FIXTURES,
  PG5_SEED_PROPERTY_FIXTURES,
  sanitizeUserRoleForLog,
  sanitizeEnterpriseFixtureForLog,
  sanitizePropertyFixtureForLog,
  safeDbIdForLog,
};