// Load the actual jose library in Jest, which cannot import this ESM-only package directly.
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const nodeCrypto = require('crypto');

const root = path.resolve(__dirname, '../../../..');
const requireFromRoot = createRequire(path.join(root, 'package.json'));
const esbuild = requireFromRoot('esbuild');

let cached;

function loadRealJose() {
  if (cached) return cached;
  const entry = path.join(root, 'node_modules/jose/dist/webapi/index.js');
  const result = esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    logLevel: 'silent',
  });
  const mod = { exports: {} };
  const context = {
    module: mod,
    exports: mod.exports,
    require: requireFromRoot,
    Buffer,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    ArrayBuffer,
    crypto: nodeCrypto.webcrypto,
    atob,
    btoa,
    setTimeout,
    clearTimeout,
    console,
    process,
    URL,
    structuredClone,
  };
  vm.runInNewContext(result.outputFiles[0].text, context);
  cached = mod.exports;
  return cached;
}

module.exports = { loadRealJose };
