/**
 * PG5 integration tests — block outbound network except loopback (P04 v2 H2).
 * Preload via jest setup or --require before backend child starts.
 */
const net = require('net');

const ALLOWED_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);
const ALLOWED_PORTS = new Set(); // dynamic test ports

function isAllowed(options, port) {
  const host = options && (options.host || options.hostname);
  if (!host || ALLOWED_HOSTS.has(String(host))) return true;
  if (host === '127.0.0.1' || host === '::1') return true;
  return false;
}

const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function patchedConnect(...args) {
  let port;
  let host;
  if (typeof args[0] === 'object' && args[0] !== null) {
    port = args[0].port;
    host = args[0].host || args[0].hostname;
  } else if (typeof args[0] === 'number') {
    port = args[0];
    host = typeof args[1] === 'string' ? args[1] : '127.0.0.1';
  }
  if (!isAllowed({ host }, port)) {
    const err = new Error(`PG5 test network blocked: ${host}:${port}`);
    err.code = 'PG5_NET_BLOCKED';
    throw err;
  }
  return originalConnect.apply(this, args);
};

module.exports = { PG5_NET_BLOCK_ACTIVE: true };