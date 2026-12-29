#!/usr/bin/env node
/**
 * PG5 worktree integrity snapshot (P04 v2 H2) — read-only git metadata.
 */
const { execSync } = require('child_process');
const path = require('path');

const worktrees = [
  'rsv360-pg5-mfa-scope',
  'rsv360-pg5-mfa-backend',
  'rsv360-pg5-mfa-enrollment',
  'rsv360-pg5-admin-login-tokens',
  'rsv360-pg5-credentials-test',
];

const base = process.env.PG5_WORKTREES_ROOT || path.join(process.env.USERPROFILE || '', 'Documents');

for (const name of worktrees) {
  const dir = path.join(base, name);
  try {
    const head = execSync('git rev-parse HEAD', { cwd: dir, encoding: 'utf8' }).trim();
    const status = execSync('git status --short', { cwd: dir, encoding: 'utf8' }).trim();
    const lines = status ? status.split('\n').length : 0;
    console.log(`${name}\t${head}\tstatus_lines=${lines}`);
  } catch (e) {
    console.log(`${name}\tmissing_or_error\t${e.message}`);
  }
}