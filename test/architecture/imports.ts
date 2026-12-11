// Why: a text scanner, not the TypeScript compiler API: TypeScript 7 has no stable JS API.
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

export type FoundImport = { specifier: string; names: string[] };

export type SourceFile = { file: string; area: Area; imports: Import[]; sends: string[] };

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

export type Comment = { line: number; ownLine: boolean; text: string };

function scanCode(text: string): { masked: string; comments: Comment[] } {
  const out = text.split('');
  const comments: Comment[] = [];
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  let line = 1;
  let lineStart = 0;
  const comment = (from: number, to: number): Comment => {
    for (let k = lineStart; k < from; k++)
      if (text[k] === '\n') {
        line++;
        lineStart = k + 1;
      }
    return { line, ownLine: !text.slice(lineStart, from).trim(), text: text.slice(from, to) };
  };
  let lastCode = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      const stop = end === -1 ? text.length : end;
      comments.push(comment(i, stop));
      blank(i, stop);
      i = stop;
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      comments.push(comment(i, stop));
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
        i++;
        continue;
      }
      blank(i + 1, j);
      lastCode = c;
      i = j + 1;
    } else if (c === '/' && text[i - 1] !== '<' && startsRegex(lastCode)) {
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
  return { masked: out.join(''), comments };
}

export const maskCode = (text: string): string => scanCode(text).masked;

export const findComments = (text: string): Comment[] => scanCode(text).comments;

const IMPORT_PATTERNS: { pattern: RegExp; whole?: true }[] = [
  { pattern: /\bimport\s+(?:type\s+)?([\w*${},\s]+?)\s+from\s*(["'])/g },
  { pattern: /\bexport\s+(?:type\s+)?(\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*(["'])/g },
  { pattern: /\bimport\s*()(["'])/g },
  { pattern: /\bimport\s*\(\s*()(["'])/g, whole: true },
];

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

const SENDS = /\bmediator\s*\.\s*send\b|\.send\s*\(\s*[\w$]+(?:Command|Query)\b/g;

export const findSends = (text: string): string[] =>
  [...maskCode(text).matchAll(SENDS)].map((match) => match[0].replace(/\s+/g, ''));

export function readSources(root: string): SourceFile[] {
  return listSources(root).map((file) => {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    return {
      file,
      area: areaOf(file),
      imports: findImports(text).map((i) => resolveImport(file, i.specifier, i.names)),
      sends: findSends(text),
    };
  });
}

const describe = (i: Import) => (i.kind === 'file' ? i.target : i.specifier);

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

// Why: the handler sits in the same file as its request type, so naming it, the default export or the
// whole module would import the handler.
const isMediatorOrRequest = (i: Extract<Import, { kind: 'file' }>) =>
  withoutExtension(i.target) === 'src/main/application/abstractions/Mediator' ||
  (/^src\/main\/application\/[^/]+\/(commands|queries)\//.test(i.target) &&
    !i.names.some((name) => name === '*' || name === 'default' || name.endsWith('Handler')));

const isRequestModule = (i: Extract<Import, { kind: 'file' }>) =>
  withoutExtension(i.target) === 'src/main/application/abstractions/Mediator' ||
  /^src\/main\/application\/[^/]+\/(commands|queries)\//.test(i.target);

const isRequest = (i: Import) =>
  i.kind === 'file' && /^src\/main\/application\/[^/]+\/(commands|queries)\//.test(i.target);

const isDriver = (file: string) =>
  file.startsWith('src/main/presentation/jobs/') || file.startsWith('src/main/presentation/startup/');

const isPortOrRule = (i: Extract<Import, { kind: 'file' }>) =>
  i.area === 'domain' || i.target.startsWith('src/main/application/abstractions/');

const NO_MEDIATOR_WHY =
  'Infrastructure is driven: the application calls it through ports. Only presentation drives the application with requests (ADR-016).';

const PORTS_WHY =
  'Ports are the contract adapters see. A port that imports a use case leaks request modules into infrastructure (ADR-016).';

const isCompositionRoot = (file: string) =>
  file === 'src/main/presentation/compositionRoot.ts' || file.startsWith('src/main/presentation/handlers/');

const isRegistration = (i: Import) =>
  i.kind === 'file' &&
  withoutExtension(i.target) === 'src/main/application/behaviors/createMediator' &&
  i.names.some((name) => name === 'register' || name === 'createMediator' || name === '*');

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
  {
    id: 'ports-no-requests',
    why: PORTS_WHY,
    check: (source) =>
      source.file.startsWith('src/main/application/abstractions/')
        ? source.imports
            .filter(isRequest)
            .map((i) => ({ rule: 'ports-no-requests', file: source.file, target: describe(i), why: PORTS_WHY }))
        : [],
  },
  layerRule(
    'infrastructure-no-presentation',
    ['infrastructure'],
    'Infrastructure implements what the application asks for; it never calls the entry points.',
    (i) => !(i.kind === 'file' && ['presentation', 'entry', 'renderer', 'preload'].includes(i.area)),
  ),
  {
    id: 'infrastructure-no-mediator',
    why: NO_MEDIATOR_WHY,
    check: (source) =>
      source.area !== 'infrastructure'
        ? []
        : [
            ...source.imports
              .filter((i) => i.kind === 'file' && isRequestModule(i))
              .map((i) => ({
                rule: 'infrastructure-no-mediator',
                file: source.file,
                target: describe(i),
                why: NO_MEDIATOR_WHY,
              })),
            ...source.sends.map((sent) => ({
              rule: 'infrastructure-no-mediator',
              file: source.file,
              target: sent,
              why: NO_MEDIATOR_WHY,
            })),
          ],
  },
  layerRule(
    'presentation-mediator-only',
    ['presentation'],
    'IPC channels and MCP tools only send commands and queries, so checks, permissions and saving cannot be skipped (ADR-002). Drivers in presentation/jobs/ and presentation/startup/ also use ports and domain rules to order use cases over time (ADR-016).',
    (i, source) =>
      isCompositionRoot(source.file) ||
      i.kind !== 'file' ||
      ['presentation', 'shared-contracts', 'shared-views'].includes(i.area) ||
      isMediatorOrRequest(i) ||
      (isDriver(source.file) && isPortOrRule(i)),
  ),
  layerRule(
    'register-only-in-presentation',
    ['domain', 'application', 'infrastructure', 'entry'],
    'The composition root decides which handler answers which request; a use case never wires the mediator itself.',
    (i, source) => source.file.startsWith('src/main/application/behaviors/') || !isRegistration(i),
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

// Why: keyed by the importing file, never by an import target: that would excuse every new file importing it.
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
  violations.map((v) => `- [${v.rule}] ${v.file}${v.target ? ` -> ${v.target}` : ''}\n  Why: ${v.why}`).join('\n');
