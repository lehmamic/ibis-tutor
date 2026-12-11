import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const rule = (what, instead) => `${what} Instead: ${instead}.`;
const CLOCK =
  'Domain and application read no clock (ADR-001, docs/architecture.md "Rule → check"): a use case stays testable with a fixed time.';
const RANDOM =
  'Domain and application use no hidden randomness (ADR-001, docs/architecture.md "Rule → check"): a test must repeat the same run.';
const ENV =
  'Domain and application read no environment (ADR-001): settings come from infrastructure, so a use case behaves the same everywhere.';
const WINDOW =
  'Every window is sandboxed with context isolation (docs/architecture.md "Security"): it gets the preload bridge, so a foreign page in it must not reach Node.';
const LINKS =
  'Links leave the app only through one place that opens https:// only (docs/architecture.md "Security"): a link from Claude or a page must not open a file or a program.';
const INPUT =
  'A handler checks no input (ADR-002, docs/architecture.md "Input validation"): the schema of the command or query checks it, so the MCP tool shows Claude the same limit and every limit exists once.';
const HANDLER = 'ClassDeclaration[id.name=/Handler$/]';
const INPUT_NAME = '/^(?:input|args)$/';
const SCHEMA =
  'a helper from application/schemas.ts (text, requiredText, textOr, boundedList, optionalDate, count …) in the schema; the handler keeps only checks that need the saved state';
const ICONS = 'Icons come only from Icon.tsx (AGENTS.md "UI", docs/design-system.md): one set, one size and stroke.';
const COLOURS =
  'Colours come only from tokens (AGENTS.md "UI", docs/design-system.md): a raw colour ignores the dark theme and the palette.';
const MAIN_OUTER_LAYERS = ['src/main/infrastructure/**/*.ts', 'src/main/presentation/**/*.ts', 'src/main/*.ts'];
const EXTERNAL_LINKS = 'src/main/infrastructure/electron/externalLinks.ts';

export default defineConfig(
  globalIgnores(['out/', 'release/', 'dist/', 'build/', '.agents/', 'prototype/', 'reference/', 'test/fixtures/']),

  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['scripts/*.ts'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Why: node:test's test() returns a promise that the runner itself waits for.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            { from: 'package', package: 'node:test', name: ['test', 'describe', 'it', 'suite'] },
          ],
        },
      ],
      // Why: React ignores what an event handler returns, so an async onClick is fine.
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
    },
  },
  {
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      'max-classes-per-file': ['error', 1],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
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
    files: ['**/*.test.{ts,tsx}', 'test/**'],
    rules: { 'max-classes-per-file': 'off' },
  },
  {
    // Why: shipped migrations never change, so no rule may ask for new code there.
    files: ['src/main/infrastructure/persistence/migrations/0*.ts'],
    rules: { 'no-useless-assignment': 'off' },
  },
  {
    files: ['src/main/domain/**/*.ts', 'src/main/application/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: rule(CLOCK, 'IClock or IStopwatch from application/abstractions') },
        { object: 'performance', property: 'now', message: rule(CLOCK, 'IStopwatch from application/abstractions') },
        {
          object: 'crypto',
          property: 'randomUUID',
          message: rule(RANDOM, 'IIdGenerator from application/abstractions'),
        },
        { object: 'process', property: 'env', message: rule(ENV, 'read the setting in infrastructure and pass it in') },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: rule(CLOCK, 'IClock.now() or IClock.today(); new Date(value) only converts a given time'),
        },
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: rule(RANDOM, 'a `random: () => number` parameter that tests fix, or IIdGenerator for ids'),
        },
        { selector: `${HANDLER} CallExpression[callee.name='clip']`, message: rule(INPUT, SCHEMA) },
        { selector: `${HANDLER} CallExpression[callee.property.name='trim']`, message: rule(INPUT, SCHEMA) },
        {
          selector: `${HANDLER} CallExpression[callee.property.name='test']:matches([callee.object.regex], [arguments.0.object.name=${INPUT_NAME}])`,
          message: rule(INPUT, SCHEMA),
        },
        {
          selector: `${HANDLER} CallExpression[callee.object.name='Math'][callee.property.name=/^(?:min|max)$/]:has(MemberExpression[object.name=${INPUT_NAME}])`,
          message: rule(INPUT, SCHEMA),
        },
        {
          selector: `${HANDLER} LogicalExpression[operator=/^(?:\\|\\||\\?\\?)$/][left.object.name=${INPUT_NAME}][right.type='Literal']`,
          message: rule(INPUT, SCHEMA),
        },
      ],
    },
  },
  {
    files: MAIN_OUTER_LAYERS,
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "NewExpression[callee.name='BrowserWindow']:not(:has(Property[key.name='sandbox'][value.value=true]))",
          message: rule(WINDOW, 'set webPreferences.sandbox to true'),
        },
        {
          selector:
            "NewExpression[callee.name='BrowserWindow'] Property[key.name=/^(contextIsolation|webSecurity)$/][value.value=false]",
          message: rule(WINDOW, 'leave contextIsolation and webSecurity on'),
        },
        {
          selector: "NewExpression[callee.name='BrowserWindow'] Property[key.name='nodeIntegration'][value.value=true]",
          message: rule(WINDOW, 'leave nodeIntegration off; the window reaches the main process through window.ibis'),
        },
      ],
    },
  },
  {
    files: MAIN_OUTER_LAYERS,
    ignores: ['**/*.test.ts', EXTERNAL_LINKS],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'shell', property: 'openExternal', message: rule(LINKS, 'openHttpsLink from ' + EXTERNAL_LINKS) },
      ],
    },
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    ignores: ['src/renderer/src/components/Icon.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react',
              allowTypeImports: true,
              message: rule(ICONS, 'add the icon to components/Icon.tsx and use <Icon name=…>'),
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TaggedTemplateExpression TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b|\\b(?:rgb|hsl)a?\\(/]',
          message: rule(
            COLOURS,
            'a var(--…) token from src/renderer/src/theme/tokens.css; add a token there if none fits',
          ),
        },
      ],
    },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  prettier,
);
