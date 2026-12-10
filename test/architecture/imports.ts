// imports.ts – Reads the imports of every source file and checks them against the layer rules (ADR-001).
//
// A small text scanner instead of the TypeScript compiler API: TypeScript 7 has no stable JS API. Comments
// and the contents of strings are masked first, so an import in a comment or in a text is not counted.
import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';

export type Area =
  | 'domain'
  | 'application'
  | 'infrastructure'
  | 'presentation'
  | 'entry'
  | 'legacy-main'
  | 'renderer'
  | 'preload'
  | 'shared-contracts'
  | 'shared-views'
  | 'shared-legacy'
  | 'test'
  | 'outside';

export type Import =
  | { kind: 'node'; specifier: string }
  | { kind: 'package'; specifier: string; name: string }
  | { kind: 'file'; specifier: string; target: string; area: Area; names: string[] };

// One import of a file. `names` are the imported bindings (`{ A, B as C }` gives A and B, a default import
// "default"). "*" means the whole module: a namespace import, `export *` or a dynamic import.
export type FoundImport = { specifier: string; names: string[] };

export type SourceFile = { file: string; area: Area; imports: Import[] };

export type Violation = { rule: string; file: string; target?: string; why: string };

export type Rule = {
  id: string;
  why: string;
  check: (source: SourceFile) => Violation[];
};

const SOURCE = /\.(ts|tsx)$/;
const TEST = /\.test\.tsx?$/;

export function listSources(root: string, dir = 'src'): string[] {
  const found: string[] = [];
  const walk = (rel: string) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.posix.join(rel, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (SOURCE.test(entry.name)) found.push(child);
    }
  };
  walk(dir);
  return found.sort();
}

// A test sits next to the file it tests (`Goal.test.ts` beside `Goal.ts`) or in test/. Tests keep no layer rule: they
// may reach the fakes in test/ and wire what they need. Only the rule "no-test-code" looks at them.
export function areaOf(file: string): Area {
  if (TEST.test(file) || file.startsWith('test/')) return 'test';
  if (file === 'src/main/index.ts') return 'entry';
  for (const layer of ['domain', 'application', 'infrastructure', 'presentation'] as const) {
    if (file.startsWith(`src/main/${layer}/`)) return layer;
  }
  if (file.startsWith('src/main/')) return 'legacy-main';
  if (file.startsWith('src/renderer/')) return 'renderer';
  if (file.startsWith('src/preload/')) return 'preload';
  if (file.startsWith('src/shared/contracts/')) return 'shared-contracts';
  if (file.startsWith('src/shared/views/')) return 'shared-views';
  if (file.startsWith('src/shared/')) return 'shared-legacy';
  return 'outside';
}

const REGEX_AFTER_WORD = new Set(
  'return typeof case do else in of new delete void throw yield await instanceof'.split(' '),
);
const startsRegex = (lastCode: string) =>
  lastCode === '' ||
  REGEX_AFTER_WORD.has(lastCode) ||
  (lastCode.length === 1 && '(,=:[!&|?{};+-*%<>~^'.includes(lastCode));

// Replaces comments with spaces and the contents of strings, template literals and regex literals with
// spaces, keeping quotes and every offset, so a regex on the result finds only real code.
export function maskCode(text: string): string {
  const out = text.split('');
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  // The last code token: a word or one punctuation character. It tells a regex `/` from a division.
  let lastCode = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      const stop = end === -1 ? text.length : end;
      blank(i, stop);
      i = stop;
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        if (text[j] === '\\') j++;
        else if (c !== '`' && text[j] === '\n') break;
        j++;
      }
      if (c === '`' && j >= text.length) {
        // A lone backtick, for example in JSX text: not a template literal.
        i++;
        continue;
      }
      blank(i + 1, j);
      lastCode = c;
      i = j + 1;
    } else if (c === '/' && startsRegex(lastCode)) {
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== '\n' && (inClass || text[j] !== '/')) {
        if (text[j] === '\\') j++;
        else if (text[j] === '[') inClass = true;
        else if (text[j] === ']') inClass = false;
        j++;
      }
      blank(i + 1, j);
      lastCode = '/';
      i = j + 1;
    } else if (/[\w$]/.test(c)) {
      let j = i + 1;
      while (j < text.length && /[\w$]/.test(text[j])) j++;
      lastCode = text.slice(i, j);
      i = j;
    } else {
      if (!/\s/.test(c)) lastCode = c;
      i++;
    }
  }
  return out.join('');
}

// Each pattern captures the import clause (or nothing) and the opening quote of the specifier.
const IMPORT_PATTERNS: { pattern: RegExp; whole?: true }[] = [
  { pattern: /\bimport\s+(?:type\s+)?([\w*${},\s]+?)\s+from\s*(["'])/g },
  { pattern: /\bexport\s+(?:type\s+)?(\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*(["'])/g },
  { pattern: /\bimport\s*()(["'])/g },
  { pattern: /\bimport\s*\(\s*()(["'])/g, whole: true },
];

// `A, { type B, C as D }` gives B, C and "default"; `* as ns` and `*` give "*".
function bindingNames(clause: string): string[] {
  const names: string[] = [];
  const braces = clause.match(/\{([^}]*)\}/);
  for (const part of braces ? braces[1].split(',') : []) {
    const name = part
      .trim()
      .replace(/^type\s+/, '')
      .split(/\s+as\s+/)[0]
      .trim();
    if (name) names.push(name);
  }
  const outside = clause.replace(/\{[^}]*\}/, '');
  if (outside.includes('*')) names.push('*');
  else {
    const local = outside
      .replace(/^\s*type\s+/, '')
      .replace(/,/g, ' ')
      .trim();
    if (local) names.push('default');
  }
  return names;
}

export function findImports(text: string): FoundImport[] {
  const masked = maskCode(text);
  const found: (FoundImport & { at: number })[] = [];
  for (const { pattern, whole } of IMPORT_PATTERNS) {
    for (const match of masked.matchAll(pattern)) {
      if (match.index > 0 && masked[match.index - 1] === '.') continue;
      const quote = match[2];
      const start = match.index + match[0].length;
      const end = text.indexOf(quote, start);
      found.push({ at: start, specifier: text.slice(start, end), names: whole ? ['*'] : bindingNames(match[1]) });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ specifier, names }) => ({ specifier, names }));
}

export const importSpecifiers = (text: string): string[] => findImports(text).map((i) => i.specifier);

const isBuiltin = (specifier: string) =>
  specifier.startsWith('node:') ||
  builtinModules.includes(specifier) ||
  builtinModules.includes(specifier.split('/')[0]);

export function resolveImport(file: string, specifier: string, names: string[] = []): Import {
  if (specifier.startsWith('.')) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier.replace(/\?.*$/, '')));
    return { kind: 'file', specifier, target, area: areaOf(target), names };
  }
  if (isBuiltin(specifier)) return { kind: 'node', specifier };
  const parts = specifier.split('/');
  const name = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  return { kind: 'package', specifier, name };
}

export function readSources(root: string): SourceFile[] {
  return listSources(root).map((file) => ({
    file,
    area: areaOf(file),
    imports: findImports(fs.readFileSync(path.join(root, file), 'utf8')).map((i) =>
      resolveImport(file, i.specifier, i.names),
    ),
  }));
}

const describe = (i: Import) => (i.kind === 'file' ? i.target : i.specifier);

// A rule for the files of one area: every import that `allowed` rejects is a violation.
const layerRule = (
  id: string,
  areas: Area[],
  why: string,
  allowed: (i: Import, source: SourceFile) => boolean,
): Rule => ({
  id,
  why,
  check: (source) =>
    areas.includes(source.area)
      ? source.imports
          .filter((i) => !allowed(i, source))
          .map((i) => ({ rule: id, file: source.file, target: describe(i), why }))
      : [],
});

const fileIn = (i: Import, areas: Area[]) => i.kind !== 'file' || areas.includes(i.area);
const SHARED: Area[] = ['shared-contracts', 'shared-views', 'shared-legacy'];

const withoutExtension = (target: string) => target.replace(/\.(ts|tsx|js|mjs)$/, '');

// The mediator, or a request type of a use case. The handler sits in the same file as the request type, so an
// import from a use case may name neither a handler, the default export nor the whole module.
const isMediatorOrRequest = (i: Extract<Import, { kind: 'file' }>) =>
  withoutExtension(i.target) === 'src/main/application/abstractions/Mediator' ||
  (/^src\/main\/application\/[^/]+\/(commands|queries)\//.test(i.target) &&
    !i.names.some((name) => name === '*' || name === 'default' || name.endsWith('Handler')));

const IN_LAYER_WHY =
  'Every file of the main process lives in one of the four layers, so its place says what it may know.';
const SHARED_WHY =
  'Shared code is either a contract both sides agree on or a view the window shows; its folder says which.';

const TEST_CODE_WHY =
  'Tests and their fakes are not part of the app: code the app runs never imports them, so the build never needs them.';

export const RULES: Rule[] = [
  layerRule(
    'no-test-code',
    [
      'domain',
      'application',
      'infrastructure',
      'presentation',
      'entry',
      'legacy-main',
      'renderer',
      'preload',
      ...SHARED,
    ],
    TEST_CODE_WHY,
    (i) => !(i.kind === 'file' && i.area === 'test'),
  ),
  {
    id: 'main-in-layer',
    why: IN_LAYER_WHY,
    check: (source) =>
      source.area === 'legacy-main' ? [{ rule: 'main-in-layer', file: source.file, why: IN_LAYER_WHY }] : [],
  },
  {
    id: 'shared-in-folder',
    why: SHARED_WHY,
    check: (source) =>
      source.area === 'shared-legacy' ? [{ rule: 'shared-in-folder', file: source.file, why: SHARED_WHY }] : [],
  },
  layerRule(
    'domain-no-io',
    ['domain'],
    'The domain holds the rules only. Without Node or Electron it runs and is tested anywhere, without files.',
    (i) => i.kind === 'file' || (i.kind === 'node' ? false : i.name !== 'electron'),
  ),
  layerRule(
    'domain-no-layers',
    ['domain'],
    'The domain is the centre: it knows no other layer, so a change outside never breaks a rule.',
    (i) => fileIn(i, ['domain']),
  ),
  layerRule(
    'application-inward',
    ['application'],
    'Use cases know only the domain and the interfaces they define; files, Claude and IPC are plugged in from outside.',
    (i) =>
      i.kind !== 'node' &&
      (i.kind !== 'package' || i.name !== 'electron') &&
      fileIn(i, ['domain', 'application', ...SHARED]),
  ),
  layerRule(
    'infrastructure-no-presentation',
    ['infrastructure'],
    'Infrastructure implements what the application asks for; it never calls the entry points.',
    (i) => !(i.kind === 'file' && ['presentation', 'entry', 'renderer', 'preload'].includes(i.area)),
  ),
  layerRule(
    'presentation-mediator-only',
    ['presentation'],
    'IPC channels and MCP tools only send commands and queries, so checks, permissions and saving cannot be skipped (ADR-002).',
    (i, source) =>
      source.file === 'src/main/presentation/compositionRoot.ts' ||
      i.kind !== 'file' ||
      ['presentation', 'shared-contracts', 'shared-views'].includes(i.area) ||
      isMediatorOrRequest(i),
  ),
  layerRule(
    'renderer-contracts-only',
    ['renderer'],
    'The window only displays. It sees the data as contracts and view models, never the code behind them.',
    (i) => i.kind !== 'file' || ['renderer', 'shared-contracts', 'shared-views'].includes(i.area),
  ),
  layerRule(
    'shared-standalone',
    [...SHARED],
    'Shared code is used by the window and the main process alike, so it may not pull either side in.',
    (i) => fileIn(i, [...SHARED, 'outside']),
  ),
];

export function findViolations(root: string, rules: Rule[] = RULES): Violation[] {
  const sources = readSources(root);
  return rules.flatMap((rule) => sources.flatMap((source) => rule.check(source)));
}

// An exception names a file that may still break a rule. Never an import target: that would excuse every new
// file that imports it.
export type Exceptions = Record<string, readonly string[]>;

const excepted = (v: Violation, exceptions: Exceptions) => (exceptions[v.rule] ?? []).includes(v.file);

export function applyExceptions(violations: Violation[], exceptions: Exceptions) {
  const open = violations.filter((v) => !excepted(v, exceptions));
  const stale = Object.entries(exceptions).flatMap(([rule, entries]) =>
    entries
      .filter((entry) => !violations.some((v) => v.rule === rule && v.file === entry))
      .map((entry) => ({ rule, entry })),
  );
  return { open, stale };
}

export const formatViolations = (violations: Violation[]) =>
  violations.map((v) => `- [${v.rule}] ${v.file}${v.target ? ` imports ${v.target}` : ''}\n  Why: ${v.why}`).join('\n');
