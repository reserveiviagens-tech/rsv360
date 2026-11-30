/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testTimeout: 30000,
  roots: ['<rootDir>/src', '<rootDir>/server', '<rootDir>/../packages/shared/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  setupFiles: ['<rootDir>/src/test/env-defaults.ts'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  globalTeardown: '<rootDir>/src/test/global-teardown.ts',
  moduleFileExtensions: ['ts', 'js', 'json', 'cjs', 'mjs'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/../apps/site-publico/$1',
    '^drizzle-orm$': '<rootDir>/../node_modules/drizzle-orm/index.js',
    '^drizzle-orm/(.*)$': '<rootDir>/../node_modules/drizzle-orm/$1',
  },
  transform: {
    '^.+\\.(ts|tsx|js|mjs)$': [
      'ts-jest',
      {
        diagnostics: false,
      },
    ],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(drizzle-orm)/)',
  ],
  collectCoverageFrom: [
    'server/modules/payments/services/payment.service.ts',
    'server/modules/payments/services/customer.service.ts',
    'server/modules/payments/services/pix.service.ts',
    'app.js',
    'src/middleware/security-config.js',
  ],
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 70,
      statements: 70,
    },
  },
};
