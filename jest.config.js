/** Pure-logic tests (theory, DSP, scoring, planner, database). Run in plain Node via ts-jest. */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { module: 'commonjs', target: 'es2022', esModuleInterop: true, strict: true, jsx: 'react', baseUrl: '.', paths: { '@/*': ['src/*'] }, types: ['jest','node'] }, diagnostics: false }] },
  moduleNameMapper: { '\\.mp3$': '<rootDir>/tests/fileStub.js', '^@/(.*)$': '<rootDir>/src/$1' },
};
