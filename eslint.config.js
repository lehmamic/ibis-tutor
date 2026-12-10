// eslint.config.js – ESLint checks the code, Prettier formats it (ADR 007). eslint-config-prettier comes last
// and turns off every rule that would argue with Prettier about layout.
// The typed rules read the types through TypeScript 6 (package "typescript"); `npm run typecheck` uses
// TypeScript 7 (package "typescript-7"), which has no API for typescript-eslint yet. See ADR 007.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // Not our code (vendored skills, the old prototype and reference pages), built output, and the fixtures
  // that break rules on purpose for the architecture tests.
  globalIgnores(['out/', 'release/', 'dist/', 'build/', '.agents/', 'prototype/', 'reference/', 'test/fixtures/']),

  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        // The scripts are in no tsconfig; they get a default project.
        projectService: { allowDefaultProject: ['scripts/*.ts'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // A promise nobody waits for hides its error. Fire and forget on purpose is written `void promise`.
      // node:test's test() returns a promise that the runner itself waits for.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            { from: 'package', package: 'node:test', name: ['test', 'describe', 'it', 'suite'] },
          ],
        },
      ],
      // React calls event handlers (onClick={async () => …}) and ignores what they return; that is fine.
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
    },
  },
  {
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      // One class per file (ADR 007); the file is named like the class (test/architecture/conventions.ts).
      'max-classes-per-file': ['error', 1],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Groups with a blank line between them: side effect imports, node:, packages, other absolute, relative.
      'simple-import-sort/imports': ['error', { groups: [['^\\u0000'], ['^node:'], ['^@?\\w'], ['^'], ['^\\.']] }],
      'simple-import-sort/exports': 'error',
    },
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: globals.browser },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    files: ['src/main/**', 'src/preload/**', 'test/**', 'scripts/**', '*.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // One class per file is a rule for the app code. A test may keep its small helper classes next to it, and
    // the shared fakes are grouped by area (test/fakes/goals.ts holds what the goal tests need).
    files: ['**/*.test.{ts,tsx}', 'test/**'],
    rules: { 'max-classes-per-file': 'off' },
  },
  {
    // Shipped migrations never change (AGENTS.md); Prettier may reformat them, but no rule asks for new code.
    files: ['src/main/infrastructure/persistence/migrations/0*.ts'],
    rules: { 'no-useless-assignment': 'off' },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  prettier,
);
