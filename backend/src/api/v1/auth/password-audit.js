/**
 * Transacional password audit (D12-A). No secrets in rows.
 */

async function assertPasswordAuditTable(client) {
  const reg = await client.query(
    `SELECT to_regclass('public.password_audit') AS audit`,
  );
  if (!reg.rows[0]?.audit) {
    const err = new Error('Password audit table unavailable');
    err.code = 'AUDIT_TABLE_MISSING';
    throw err;
  }
}

/**
 * @param {import('pg').PoolClient} client
 * @param {string} event
 * @param {{ userId: number|string, role?: string, ip?: string, surface?: string, detail?: string }} fields
 */
async function insertPasswordAuditTx(client, event, fields = {}) {
  await assertPasswordAuditTable(client);
  await client.query(
    `INSERT INTO password_audit (event, user_id, role, ip_address, surface, detail)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      event,
      fields.userId,
      fields.role || null,
      fields.ip || null,
      fields.surface || null,
      fields.detail || null,
    ],
  );
}

module.exports = {
  insertPasswordAuditTx,
  assertPasswordAuditTable,
};