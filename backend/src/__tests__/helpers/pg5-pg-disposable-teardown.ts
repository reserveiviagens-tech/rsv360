import { spawnSync } from 'child_process';
import type { Pool } from 'pg';

/** MF-C — deterministic teardown for PG5 disposable Docker integrations. */
export async function teardownPg5DisposableIntegration(opts: {
  pool?: Pool;
  container: string;
  started: boolean;
}): Promise<void> {
  const { pool, container, started } = opts;
  try {
    jest.resetModules();
    const refresh = require('../../api/v1/auth/refresh-token.service');
    if (typeof refresh.endPoolForTests === 'function') {
      await refresh.endPoolForTests();
    }
  } catch {
    /* module may be unloaded */
  }
  if (pool) {
    pool.removeAllListeners('error');
    await pool.end();
  }
  if (started) {
    spawnSync('docker', ['stop', container], { stdio: 'pipe', timeout: 30000 });
    spawnSync('docker', ['rm', container], { stdio: 'pipe' });
  }
  delete process.env.DATABASE_URL;
}