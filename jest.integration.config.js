/* eslint-env node */
// Live Supabase integration tests (T015; later T042/T060/T079). Plain Node, not the `jest-expo`
// preset from package.json: jest-expo replaces `fetch` with `expo/fetch`, whose native module is
// stubbed in Jest, so real network requests fail. Unit and mocked tests stay on `npm test`.
//
// Env comes from the Git-ignored `.env` (project URL, publishable key) and `.env.test.local`
// (test users); shell values win. Run: `npm run test:integration`.
for (const file of ['.env', '.env.test.local']) {
  try {
    process.loadEnvFile(`${__dirname}/${file}`);
  } catch {
    // Missing file: the suites skip themselves without their env.
  }
}

module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/tests/integration/auth/rls-isolation.test.ts',
    '<rootDir>/tests/integration/auth/account-deletion.test.ts',
    '<rootDir>/tests/integration/persons/rls-isolation.test.ts',
    '<rootDir>/tests/integration/occasions/rls-isolation.test.ts',
    '<rootDir>/tests/integration/transactions/rls-isolation.test.ts',
  ],
  transform: { '\\.[jt]sx?$': 'babel-jest' },
  transformIgnorePatterns: ['/node_modules/(?!expo/virtual/)'],
  // supabase-js keeps auto-refresh timers alive after the suite finishes.
  forceExit: true,
};
