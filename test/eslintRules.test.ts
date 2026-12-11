import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';

const ROOT = path.resolve(import.meta.dirname, '..');

const ARCHITECTURE_RULES = ['no-restricted-properties', 'no-restricted-syntax', 'no-restricted-imports'];

// Why without types: the snippets are not part of a tsconfig, and these rules read only the syntax.
const eslint = new ESLint({
  cwd: ROOT,
  overrideConfig: [{ files: ['**/*.{ts,tsx}'], ...tseslint.configs.disableTypeChecked }],
});

async function found(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(ROOT, file) });
  return result.messages
    .filter((m) => m.ruleId && ARCHITECTURE_RULES.includes(m.ruleId))
    .map((m) => `${m.ruleId}: ${m.message}`);
}

async function catches(file: string, code: string, why: RegExp): Promise<void> {
  const messages = await found(file, code);
  assert.equal(messages.length, 1, `${file} should report once:\n${code}\ngot ${JSON.stringify(messages)}`);
  assert.match(messages[0], why);
  assert.match(messages[0], / Instead: /);
}

async function passes(file: string, code: string): Promise<void> {
  assert.deepEqual(await found(file, code), [], `${file} should pass:\n${code}`);
}

test('domain and application read no clock: Date.now, performance.now and new Date() are caught', async () => {
  for (const file of ['src/main/domain/x/a.ts', 'src/main/application/x/commands/A.ts']) {
    await catches(file, 'export const at = Date.now();\n', /no clock.*IClock/);
    await catches(file, 'export const at = performance.now();\n', /no clock.*IStopwatch/);
    await catches(file, 'export const at = new Date();\n', /no clock.*IClock\.now\(\)/);
    await passes(file, 'export const at = (iso: string) => new Date(iso).getTime();\n');
  }
  await passes('src/main/infrastructure/system/x.ts', 'export const at = () => Date.now() + new Date().getTime();\n');
  await passes('src/main/domain/x/a.test.ts', 'export const at = Date.now();\n');
});

test('domain and application use no hidden randomness: Math.random() and crypto.randomUUID are caught', async () => {
  const file = 'src/main/domain/x/a.ts';
  await catches(file, 'export const pick = () => Math.random();\n', /no hidden randomness.*random: \(\) => number/);
  await catches(file, 'export const id = () => crypto.randomUUID();\n', /no hidden randomness.*IIdGenerator/);
  await passes(file, 'export const pick = (random: () => number = Math.random) => random();\n');
  await passes('src/main/infrastructure/system/ids.ts', 'export const id = () => crypto.randomUUID();\n');
});

test('domain and application read no environment', async () => {
  await catches('src/main/application/x/A.ts', 'export const on = process.env.IBIS_X;\n', /no environment/);
  await passes('src/main/infrastructure/x/A.ts', 'export const on = process.env.IBIS_X;\n');
});

test('every window is sandboxed with context isolation', async () => {
  const file = 'src/main/infrastructure/electron/Win.ts';
  await catches(file, 'new BrowserWindow({ webPreferences: {} });\n', /sandboxed.*sandbox to true/);
  await catches(
    file,
    'new BrowserWindow({ webPreferences: { sandbox: true, contextIsolation: false } });\n',
    /sandboxed.*contextIsolation/,
  );
  await catches(
    file,
    'new BrowserWindow({ webPreferences: { sandbox: true, nodeIntegration: true } });\n',
    /sandboxed.*nodeIntegration off/,
  );
  await passes(file, 'new BrowserWindow({ webPreferences: { sandbox: true, contextIsolation: true } });\n');
  await catches('src/main/index.ts', 'new BrowserWindow({});\n', /sandboxed/);
});

test('links leave the app only through openHttpsLink', async () => {
  const code = "import { shell } from 'electron';\nvoid shell.openExternal('https://x');\n";
  await catches('src/main/infrastructure/setup/tools.ts', code, /one place that opens https:\/\/ only.*openHttpsLink/);
  await catches('src/main/presentation/x.ts', code, /openHttpsLink/);
  await passes('src/main/infrastructure/electron/externalLinks.ts', code);
});

test('icons come only from Icon.tsx; a type import of lucide-react passes', async () => {
  await catches(
    'src/renderer/src/pages/X.tsx',
    "import { Star } from 'lucide-react';\nexport const a = Star;\n",
    /Icon\.tsx.*<Icon name=/,
  );
  await passes(
    'src/renderer/src/pages/X.tsx',
    "import type { LucideIcon } from 'lucide-react';\nexport type A = LucideIcon;\n",
  );
  await passes(
    'src/renderer/src/components/Icon.tsx',
    "import { Star } from 'lucide-react';\nexport const a = Star;\n",
  );
});

test('colours in styles come only from tokens', async () => {
  const file = 'src/renderer/src/components/X.styled.tsx';
  const styled = (css: string) => `import { styled } from 'next-yak';\nexport const A = styled.div\`\n  ${css}\n\`;\n`;
  await catches(file, styled('background: #fff;'), /tokens.*tokens\.css/);
  await catches(file, styled('color: rgba(0, 0, 0, 0.5);'), /tokens/);
  await catches(file, styled('border-color: hsl(200 50% 50%);'), /tokens/);
  await passes(file, styled('background: var(--figure-paper);'));
  await passes('src/renderer/src/lib/avatar.ts', "export const sky = '#1b2350';\n");
});

test('a handler checks no input; the same code passes in the schema', async () => {
  const file = 'src/main/application/x/commands/A.ts';
  const handler = (body: string) =>
    `export class ACommandHandler {\n  handle(input: { text: string; n: number }, args = input) {\n    ${body}\n  }\n}\n`;
  const schema = (body: string) =>
    `const input = { text: '', n: 0 }, args = input;\nexport const schema = () => ${body};\n`;
  const checks = [
    'return clip(input.text, 500);',
    'return input.text.trim();',
    'return /^\\d+$/.test(input.text);',
    'return DATE.test(args.text);',
    'return Math.min(60, input.n);',
    "return input.text || 'Hallo';",
    'return args.n ?? 15;',
  ];
  for (const check of checks) {
    await catches(file, handler(check), /handler checks no input.*schemas\.ts/);
    await passes(file, schema(check.replace(/^return /, '').replace(/;$/, '')));
  }
  await passes(file, handler('return input.text || undefined;'));
  await passes(file, handler('return Math.min(60, stored.n);'));
});
