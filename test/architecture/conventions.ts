import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { z } from 'zod';

import type { KidFileName } from '../../src/shared/contracts/kidFiles.ts';
import { type Comment, findComments, importSpecifiers, maskCode, type Violation } from './imports.ts';

export type UseCase = { aggregate: string; kind: 'command' | 'query'; name: string; file?: string; at: string };

const KINDS = { commands: 'command', queries: 'query' } as const;

const TEST = /\.test\.ts$/;

const dirs = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
    : [];

export function findUseCases(applicationDir: string): UseCase[] {
  const found: UseCase[] = [];
  for (const aggregate of dirs(applicationDir)) {
    for (const [folder, kind] of Object.entries(KINDS)) {
      const base = path.join(applicationDir, aggregate, folder);
      if (!fs.existsSync(base)) continue;
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        const at = path.posix.join(aggregate, folder, entry.name);
        if (entry.isDirectory()) {
          const file = [`${entry.name}.ts`, 'index.ts']
            .map((f) => path.join(base, entry.name, f))
            .find((f) => fs.existsSync(f));
          found.push({ aggregate, kind, name: entry.name, file, at });
        } else if (/\.ts$/.test(entry.name) && !entry.name.endsWith('.d.ts') && !TEST.test(entry.name)) {
          found.push({ aggregate, kind, name: entry.name.replace(/\.ts$/, ''), file: path.join(base, entry.name), at });
        }
      }
    }
  }
  return found;
}

const isHandler = (value: unknown) =>
  (typeof value === 'function' && typeof value.prototype?.handle === 'function') ||
  (typeof value === 'object' && value !== null && typeof (value as { handle?: unknown }).handle === 'function');

export async function checkUseCase(useCase: UseCase): Promise<string[]> {
  if (!useCase.file) return [`${useCase.at}: the folder needs ${useCase.name}.ts or index.ts`];
  const suffix = useCase.kind === 'command' ? 'Command' : 'Query';
  const requestName = `${useCase.name}${suffix}`;
  const handlerName = `${requestName}Handler`;
  const exports = (await import(pathToFileURL(useCase.file).href)) as Record<string, unknown>;
  const problems: string[] = [];
  const request = exports[requestName] as { kind?: unknown; name?: unknown; schema?: unknown } | undefined;
  if (!request) problems.push(`${useCase.at}: exports no ${requestName}`);
  else {
    if (!(request.schema instanceof z.ZodType))
      problems.push(`${useCase.at}: ${requestName}.schema is not a zod schema`);
    if (request.kind !== useCase.kind) problems.push(`${useCase.at}: ${requestName}.kind must be "${useCase.kind}"`);
    if (request.name !== useCase.name) problems.push(`${useCase.at}: ${requestName}.name must be "${useCase.name}"`);
  }
  if (!isHandler(exports[handlerName])) problems.push(`${useCase.at}: exports no ${handlerName} with a handle method`);
  return problems;
}

export async function checkConventions(applicationDir: string): Promise<string[]> {
  const problems = await Promise.all(findUseCases(applicationDir).map(checkUseCase));
  return problems.flat();
}

const TESTED_FOLDERS = ['commands', 'queries', 'eventHandlers'];

export function checkUseCaseTests(applicationDir: string): string[] {
  const missing: string[] = [];
  for (const aggregate of dirs(applicationDir)) {
    for (const folder of TESTED_FOLDERS) {
      const base = path.join(applicationDir, aggregate, folder);
      if (!fs.existsSync(base)) continue;
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        const at = `${aggregate}/${folder}/${entry.name}`;
        if (entry.isDirectory()) {
          if (!fs.readdirSync(path.join(base, entry.name)).some((f) => TEST.test(f)))
            missing.push(`${at}: has no test inside`);
        } else if (entry.name.endsWith('.ts') && !TEST.test(entry.name)) {
          if (!fs.existsSync(path.join(base, entry.name.replace(/\.ts$/, '.test.ts'))))
            missing.push(`${at}: has no ${entry.name.replace(/\.ts$/, '.test.ts')} next to it`);
        }
      }
    }
  }
  return missing;
}

const HANDLER_CLASS = /\bclass\s+(\w+)[^{]*\bimplements\b[^{]*\bIDomainEventHandler\b/g;
const HANDLER_PLACE = /^application\/[^/]+\/eventHandlers\/[^/]+\.ts$/;

function tsFiles(dir: string, root = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return tsFiles(full, root);
    return e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') && !TEST.test(e.name)
      ? [path.relative(root, full).split(path.sep).join('/')]
      : [];
  });
}

export function checkEventHandlers(mainDir: string): { handlers: string[]; problems: string[] } {
  const handlers: string[] = [];
  const problems: string[] = [];
  for (const file of tsFiles(mainDir)) {
    const names = [...fs.readFileSync(path.join(mainDir, file), 'utf8').matchAll(HANDLER_CLASS)].map((m) => m[1]);
    for (const name of names) {
      handlers.push(name);
      if (!HANDLER_PLACE.test(file))
        problems.push(
          `${file}: ${name} implements IDomainEventHandler but is not in application/<aggregate>/eventHandlers/`,
        );
    }
    if (!names.length && file.split('/').includes('eventHandlers'))
      problems.push(`${file}: lives in eventHandlers/ but implements no IDomainEventHandler`);
  }
  return { handlers, problems };
}

const SKIPS_UNIT_OF_WORK = /unitOfWork:\s*false/;
export const KID_FILE_OWNERS: Record<KidFileName, string> = {
  'profile.json': 'infrastructure/practice/JsonProgressRepository.ts',
  'subjects.json': 'infrastructure/persistence/JsonSubjectRepository.ts',
  'appointments.json': 'infrastructure/persistence/JsonGoalRepository.ts',
  'learning.json': 'infrastructure/practice/JsonLearningStateRepository.ts',
  'words.json': 'infrastructure/content/JsonContentRepository.ts',
  'tasks.json': 'infrastructure/content/JsonContentRepository.ts',
  'goals.json': 'infrastructure/persistence/JsonGoalRepository.ts',
  'plan.json': 'infrastructure/persistence/JsonGoalRepository.ts',
  'material.json': 'infrastructure/material/JsonMaterialRepository.ts',
  'days.json': 'infrastructure/catalogs/JsonDayTimesRepository.ts',
  'topics.json': 'infrastructure/persistence/JsonTopicRepository.ts',
  'missions.json': 'infrastructure/persistence/JsonMissionRepository.ts',
  'glossary.json': 'infrastructure/persistence/JsonGlossaryRepository.ts',
  'sources.json': 'infrastructure/persistence/JsonSourceNotesRepository.ts',
  'notes.json': 'infrastructure/persistence/JsonNoteRepository.ts',
  'records.json': 'infrastructure/persistence/JsonLearningRecordRepository.ts',
  'ratings.json': 'infrastructure/persistence/JsonSelfRatingRepository.ts',
  'lessons.json': 'infrastructure/persistence/JsonLessonRepository.ts',
  'references.json': 'infrastructure/persistence/JsonReferenceRepository.ts',
  'avatars.json': 'infrastructure/persistence/JsonAvatarRepository.ts',
};
// Why each entry has its write pattern: a folder or a file outside KidFiles is written with writeJson or a helper of
// its owner, so the check looks for the helper and for the path's literal name.
export const KID_PATH_OWNERS = {
  'sessions/': {
    owner: 'infrastructure/practice/JsonSessionRepository.ts',
    write: /\bsessionPath\(|\b(?:writeJson|writeFileAtomic)\([^;]*["']sessions["']/,
  },
  'inbox/': {
    owner: 'infrastructure/jobs/JsonJobRepository.ts',
    write: /\bsaveJob\(|\b(?:writeJson|writeFileAtomic)\([^;]*(?:\bjobFile\b|["']inbox["'])/,
  },
  'worksheets/ws-*.json': {
    owner: 'infrastructure/worksheets/JsonWorksheetRepository.ts',
    write: /\bwriteWorksheet\(|\b(?:writeJson|writeFileAtomic)\([^;]*(?:\bworksheetFile\b|["']worksheets["'])/,
  },
  'worksheets/*.pdf': {
    owner: 'infrastructure/worksheets/FileWorksheets.ts',
    write: /\b(?:writeJson|writeFileAtomic|writeFile)\([^;]*(?:\bworksheetPdf\b|["'][^"'\n]*\.pdf["'])/,
  },
  'worksheets/*-scan.*': {
    owner: 'infrastructure/worksheets/FileWorksheets.ts',
    write: /\bscanFile\(|\b(?:writeJson|writeFileAtomic|writeFile)\([^;]*-scan\b/,
  },
  'material/': {
    owner: 'infrastructure/material/FileMaterialStore.ts',
    write: /\bmaterialFile\(|\b(?:writeJson|writeFileAtomic|writeFile)\([^;]*["']material["']/,
  },
  'originals/': {
    owner: 'infrastructure/material/FileMaterialStore.ts',
    write: /\boriginalFile\(|\b(?:writeJson|writeFileAtomic|writeFile)\([^;]*["']originals["']/,
  },
  'prints/': {
    owner: 'infrastructure/lessons/FileSheetPrinter.ts',
    write: /\bprintFile\(|\b(?:writeJson|writeFileAtomic|writeFile)\([^;]*["']prints["']/,
  },
  'tutor/current.json': {
    owner: 'infrastructure/practice/FileRunningPractices.ts',
    write: /\bpracticeFile\(|\b(?:writeJson|writeFileAtomic|rm)\([^;]*["']current\.json["']/,
  },
  'tutor/alone.json': {
    owner: 'infrastructure/practice/FileRunningPractices.ts',
    write: /\bpracticeFile\(|\b(?:writeJson|writeFileAtomic|rm)\([^;]*["']alone\.json["']/,
  },
} as const;
// Why apart from KID_PATH_OWNERS: these logs are appended at once, outside the unit of work (ADR-003, ADR-009).
export const KID_LOG_OWNERS = {
  'journal.jsonl': { owner: 'infrastructure/ibis/FileJournal.ts', why: "Ibis' own notes between conversations" },
  'tutor/talk.jsonl': {
    owner: 'infrastructure/ibis/FileTranscript.ts',
    why: 'the transcript of a talk until it is handed over',
  },
  'events.jsonl': { owner: 'infrastructure/events/eventFile.ts', why: 'the events for Ibis (ADR-003)' },
  'events.taking.jsonl': {
    owner: 'infrastructure/events/eventFile.ts',
    why: 'a leftover of versions up to 1.0.0-alpha.5',
  },
} as const;
const OWNERS = new Set(Object.values(KID_FILE_OWNERS));
const STORAGE = 'infrastructure/persistence/storage.ts';
const MIGRATIONS = 'infrastructure/persistence/migrations/';

export function checkUnitOfWork(mainDir: string): string[] {
  const problems: string[] = [];
  for (const file of tsFiles(mainDir)) {
    const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
    if (
      file.startsWith('application/') &&
      !file.startsWith('application/behaviors/') &&
      file !== 'application/abstractions/IEventLog.ts'
    ) {
      if (/\bIEventLog\b/.test(source.replace(/^\s*\/\/.*$/gm, '')))
        problems.push(`${file}: uses IEventLog; events go through the unit of work (raise them on an aggregate)`);
      if (/\bevents\.write\(/.test(source)) problems.push(`${file}: writes events by hand; raise them on an aggregate`);
    }
    const lines = source.split('\n');
    lines.forEach((line, i) => {
      if (!SKIPS_UNIT_OF_WORK.test(line)) return;
      if (!file.startsWith('application/ibis/commands/'))
        return problems.push(
          `${file}: skips the unit of work; only Ibis' own commands may (application/ibis/commands/)`,
        );
      let start = i;
      while (start > 0 && /^\s/.test(lines[start])) start--;
      let at = start - 1;
      const comment: string[] = [];
      while (at >= 0 && lines[at].trimStart().startsWith('//')) comment.unshift(lines[at--]);
      if (!/^\s*\/\/\s*Why\b/.test(comment[0] ?? '') || !/UnitOfWork/.test(comment.join(' ')))
        problems.push(
          `${file}: skips the unit of work without a comment above that says why ("// Why no UnitOfWork: …")`,
        );
    });
    if (file.startsWith(MIGRATIONS)) continue;
    const before = problems.length;
    for (const [name, owner] of Object.entries(KID_FILE_OWNERS)) {
      if (file !== owner && new RegExp(`writeKidFile\\([^)]*["']${name.replace('.', '\\.')}["']`).test(source))
        problems.push(`${file}: writes ${name}; only ${owner} may`);
    }
    if (problems.length === before && !OWNERS.has(file) && file !== STORAGE && /\bwriteKidFile\(/.test(source))
      problems.push(`${file}: writes a kid file; only the repository that owns it may (KID_FILE_OWNERS)`);
    for (const [where, { owner, write }] of Object.entries(KID_PATH_OWNERS))
      if (file !== owner && write.test(source))
        problems.push(`${file}: writes ${where.endsWith('/') ? 'into ' : ''}${where}; only ${owner} may`);
  }
  return [...new Set(problems)];
}

const KID_FOLDER_BINDING = /\b(?:const|let)\s+(\w+)\s*=\s*kidFolder\(/g;
const kidJoin = (source: string) => {
  const bound = [...source.matchAll(KID_FOLDER_BINDING)].map((m) => m[1]);
  const start = ['kidFolder\\([^)]*\\)', ...bound.map((name) => `${name}\\b`)].join('|');
  return new RegExp(`\\bpath\\.join\\(\\s*(?:${start})((?:\\s*,\\s*["'][^"'\\n]+["'])+)`, 'g');
};
const LITERAL = /["']([^"'\n]+)["']/g;

export function kidPathOwners(): [string, string][] {
  return [
    ...Object.entries(KID_FILE_OWNERS),
    ...Object.entries(KID_PATH_OWNERS).map(([where, { owner }]): [string, string] => [where, owner]),
    ...Object.entries(KID_LOG_OWNERS).map(([where, { owner }]): [string, string] => [where, owner]),
  ];
}

const parts = (where: string) => where.split('/').filter(Boolean);
const samePart = (owned: string, joined: string) =>
  new RegExp(`^${owned.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(joined);
const covers = (owned: string, joined: string) => {
  const [a, b] = [parts(owned), parts(joined)];
  return a.slice(0, b.length).every((part, i) => samePart(part, b[i]));
};

// Why: a kid file or folder is read and written only by its owner, so every rule about it sits in one place; Claude
// gets the bare kid folder as its working folder, which joins no name.
export function checkKidPathsOwned(mainDir: string, owned = kidPathOwners()): string[] {
  return tsFiles(mainDir)
    .filter((file) => file !== STORAGE && !file.startsWith(MIGRATIONS))
    .flatMap((file) => {
      const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
      return [...source.matchAll(kidJoin(source))].flatMap((m) => {
        const joined = [...m[1].matchAll(LITERAL)].map((l) => l[1]).join('/');
        const owners = [...new Set(owned.filter(([where]) => covers(where, joined)).map(([, owner]) => owner))];
        if (!owners.length)
          return [
            `${file}: uses ${joined} in the kid folder, which has no owner; add it to the owners in test/architecture/conventions.ts`,
          ];
        return owners.includes(file)
          ? []
          : [`${file}: uses ${joined} in the kid folder; only ${owners.join(' or ')} may`];
      });
    });
}

// Why: these hand the agent, or a script the agent runs, the bare kid folder as its working folder; they join no name to it.
export const AGENT_WORKING_FOLDERS = [
  'infrastructure/agents/claude/ClaudeAgent.ts',
  'infrastructure/agents/antigravity/AntigravityAgent.ts',
  'infrastructure/agents/codex/CodexAgent.ts',
  'infrastructure/jobs/AgentWork.ts',
  'infrastructure/worksheets/worksheetCheck.ts',
  'infrastructure/skills/SandboxSkillScripts.ts',
] as const;

const KID_FOLDER_REFERENCE = /\bkidFolder\b/;

// Why: a file that never reaches the kid folder cannot join a name to it, however the path is built.
export function checkKidFolderCallers(
  mainDir: string,
  allowed: readonly string[] = [...kidPathOwners().map(([, owner]) => owner), ...AGENT_WORKING_FOLDERS],
): string[] {
  const may = new Set(allowed);
  return tsFiles(mainDir)
    .filter((file) => file !== STORAGE && !file.startsWith(MIGRATIONS) && !may.has(file))
    .filter((file) => KID_FOLDER_REFERENCE.test(fs.readFileSync(path.join(mainDir, file), 'utf8')))
    .map(
      (file) =>
        `${file}: references kidFolder; only the owners of kid data, persistence/storage.ts and the places in AGENT_WORKING_FOLDERS may`,
    );
}

const COMPOSITION_ROOT = 'presentation/compositionRoot.ts';
const PARTICIPANTS = /\bparticipants:\s*\[([^\]]*)\]/;

export function kidDataOwners(): string[] {
  return [
    ...new Set([...Object.values(KID_FILE_OWNERS), ...Object.values(KID_PATH_OWNERS).map((p) => p.owner)]),
  ].sort();
}

export function participantOrder(mainDir: string): string[] {
  const root = fs.readFileSync(path.join(mainDir, COMPOSITION_ROOT), 'utf8');
  return (PARTICIPANTS.exec(root)?.[1] ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
}

// Why: an owner outside the participants would write at once, so a failed command would leave half its change.
export function checkOwnersTakePart(mainDir: string, owners = kidDataOwners()): string[] {
  const root = fs.readFileSync(path.join(mainDir, COMPOSITION_ROOT), 'utf8');
  const participants = new Set((PARTICIPANTS.exec(root)?.[1] ?? '').split(',').map((name) => name.trim()));
  return owners.flatMap((owner) => {
    const source = fs.readFileSync(path.join(mainDir, owner), 'utf8');
    const className = /\bexport\s+class\s+(\w+)/.exec(source)?.[1];
    if (!className) return [`${owner}: owns kid data but exports no class`];
    const builtIn = (text: string) => new RegExp(`\\bconst\\s+(\\w+)\\s*=\\s*new\\s+${className}\\(`).exec(text)?.[1];
    const shared = builtIn(source);
    const variable =
      builtIn(root) ?? (shared && new RegExp(`\\bimport\\s*\\{[^}]*\\b${shared}\\b`).test(root) ? shared : undefined);
    if (!variable) return [`${owner}: ${className} is not built in ${COMPOSITION_ROOT}`];
    return participants.has(variable)
      ? []
      : [`${owner}: ${className} (${variable}) owns kid data but is not a unit of work participant`];
  });
}

export const EVENT_WRITERS = [
  'application/behaviors/UnitOfWorkBehavior.ts',
  'application/conversation/IbisHost.ts',
  'application/conversation/transcriptRules.ts',
  'infrastructure/events/',
];

const EVENT_WRITE =
  /\beventLog\.(?:tell|write|keep|requeue)\(|\bevents\.(?:write|tell|requeue)\(|\b(?:pushEvent|saveEvent)\(/;
const EVENT_LOG_IMPORT = /\bimport\b[^;]*?["'][^"']*events\/JsonlEventLog(?:\.ts)?["']/;
const EVENT_LOG_WIRING = 'presentation/compositionRoot.ts';

export function checkEventWriters(mainDir: string): string[] {
  const allowed = (file: string) => EVENT_WRITERS.some((w) => (w.endsWith('/') ? file.startsWith(w) : file === w));
  return tsFiles(mainDir)
    .filter((file) => !allowed(file))
    .flatMap((file) => {
      const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
      if (EVENT_WRITE.test(source))
        return [`${file}: writes events by hand; raise them on an aggregate (ADR-003, ADR-009)`];
      if (file !== EVENT_LOG_WIRING && EVENT_LOG_IMPORT.test(source))
        return [`${file}: imports the event log; only the unit of work and the places ADR-009 allows may (ADR-003)`];
      return [];
    });
}

const IBIS_ADAPTERS = ['infrastructure/ibis/', 'application/conversation/'];
const KID_DATA_READ =
  /\b(?:readKidFile|readJson|readLines|appendLine|recentSessions|readWorksheets?)\(|\bfs\.readFile\(/;
const IBIS_LOGS: readonly string[] = Object.values(KID_LOG_OWNERS).map((log) => log.owner);
const USE_CASE_IMPORT = /["'][^"']*\/[^/"']+\/(?:commands|queries)\/[^"']+["']/;
const GLOBAL_MEDIATOR = /\buseMediator\b|["'][^"']*system\/mediator(?:\.ts)?["']/;

// Why: the conversation module and the episodes only carry messages to and from the agent; the use cases decide and
// read through repositories.
export function checkIbisAdapters(mainDir: string): string[] {
  return tsFiles(mainDir).flatMap((file) => {
    const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
    const found: string[] = [];
    if (GLOBAL_MEDIATOR.test(source))
      found.push(`${file}: sends requests through a global mediator; return them to the caller`);
    if (!IBIS_ADAPTERS.some((folder) => file.startsWith(folder))) return found;
    if (!IBIS_LOGS.includes(file) && KID_DATA_READ.test(source))
      found.push(`${file}: reads the kid's data; the Ibis use cases read through repositories`);
    if (USE_CASE_IMPORT.test(source)) found.push(`${file}: uses a command or query; an episode is only an adapter`);
    return found;
  });
}

// Why: ESLint (max-classes-per-file) only counts the classes; this check reads their names.
const CLASS = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/gm;
const USE_CASE_FILE = /^main\/application\/[^/]+\/(commands|queries)\/([^/.]+)(?:\.ts|\/(?:\2|index)\.ts)$/;

function sourceFiles(dir: string, root = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full, root);
    return /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') && !/\.test\.tsx?$/.test(e.name)
      ? [path.relative(root, full).split(path.sep).join('/')]
      : [];
  });
}

export function checkClassFiles(srcDir: string): string[] {
  const problems: string[] = [];
  for (const file of sourceFiles(srcDir)) {
    const names = [...fs.readFileSync(path.join(srcDir, file), 'utf8').matchAll(CLASS)].map((m) => m[1]);
    // Why: none, or several: max-classes-per-file reports those.
    if (names.length !== 1) continue;
    const [name] = names;
    const useCase = file.match(USE_CASE_FILE);
    if (useCase) {
      const handler = `${useCase[2]}${useCase[1] === 'commands' ? 'Command' : 'Query'}Handler`;
      if (name !== handler)
        problems.push(
          `${file}: a use case file holds its handler, so its class must be called ${handler}, not ${name} (one class per file, named like the use case: ADR-007, ADR-001)`,
        );
      continue;
    }
    const base = path.basename(file).replace(/\.tsx?$/, '');
    if (base !== name)
      problems.push(
        `${file}: holds the class ${name}, so the file must be called ${name}${path.extname(file)} (one class per file, named like the class, so it is found by its name: ADR-007)`,
      );
  }
  return problems;
}

const TOOL_DIRECTIVE = /^(?:\/\/\/?|\/\*+)\s*(?:eslint-disable|eslint-enable|@ts-|prettier-ignore|<reference\b)/;
const WHY = /^(?:\/\/|\/\*+)\s*Why\b/;

const MAX_WHY_CONTINUATION_LINES = 2;

export function forbiddenComments(text: string): Comment[] {
  const forbidden: Comment[] = [];
  let whyContinuesAt = 0;
  let continuationLines = 0;
  for (const comment of findComments(text)) {
    const isWholeLineSlash = comment.ownLine && comment.text.startsWith('//');
    const continuesWhy =
      isWholeLineSlash && comment.line === whyContinuesAt && continuationLines < MAX_WHY_CONTINUATION_LINES;
    if (WHY.test(comment.text) || continuesWhy) {
      continuationLines = continuesWhy ? continuationLines + 1 : 0;
      whyContinuesAt = isWholeLineSlash ? comment.line + 1 : 0;
      continue;
    }
    whyContinuesAt = 0;
    continuationLines = 0;
    if (!TOOL_DIRECTIVE.test(comment.text)) forbidden.push(comment);
  }
  return forbidden;
}

function codeFiles(dir: string, root: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    const rel = path.relative(root, full).split(path.sep).join('/');
    if (e.isDirectory()) return rel === 'test/fixtures' || e.name === 'node_modules' ? [] : codeFiles(full, root);
    return /\.tsx?$/.test(e.name) ? [rel] : [];
  });
}

export function checkComments(root: string, dirs = ['src', 'test', 'scripts']): string[] {
  return dirs.flatMap((dir) =>
    codeFiles(path.join(root, dir), root).flatMap((file) =>
      forbiddenComments(fs.readFileSync(path.join(root, file), 'utf8')).map(
        (c) =>
          `${file}:${c.line}: ${c.text.split('\n')[0].slice(0, 80)} (no comments in code; only "// Why: …" or a tool directive: ADR 008)`,
      ),
    ),
  );
}

const VIEWS_DIR = path.join('src', 'shared', 'views');

export const VIEWS_NO_LOGIC = {
  id: 'views-no-logic',
  why: 'A view is only a shape the window shows. Rules live in the domain and reach the window as query results, so they exist once.',
};

export async function findLogicInViews(root: string): Promise<Violation[]> {
  const dir = path.join(root, VIEWS_DIR);
  const found: Violation[] = [];
  for (const name of tsFiles(dir).sort()) {
    const file = path.posix.join('src/shared/views', name);
    const exports = (await import(pathToFileURL(path.join(dir, name)).href)) as Record<string, unknown>;
    for (const [exported, value] of Object.entries(exports))
      if (typeof value === 'function')
        found.push({ rule: VIEWS_NO_LOGIC.id, file, target: exported, why: VIEWS_NO_LOGIC.why });
  }
  return found;
}

const KID_DATA_HELPERS = [
  'readKidFile',
  'recentSessions',
  'listKids',
  'readJob',
  'inbox',
  'saveJob',
  'readWorksheet',
  'writeWorksheet',
  'listWorksheets',
  'worksheetFile',
  'practiceFile',
  'sessionPath',
];
const HELPER = `\\b(?:${KID_DATA_HELPERS.join('|')})\\b`;
const KID_DATA_MODULE = `/(?:storage|${['JsonJobRepository', 'JsonWorksheetRepository', 'FileRunningPractices', 'JsonSessionRepository'].join('|')})`;
const RAW_KID_READS = [
  new RegExp(`\\bimport\\s*\\{[^}]*${HELPER}[^}]*\\}\\s*from\\s*["'][^"']*${KID_DATA_MODULE}(?:\\.ts)?["']`),
  new RegExp(`\\bstorage\\.${HELPER}\\(`),
];
const RAW_JSON_IN_KID_FOLDER = /\breadJson\b[\s\S]*\bkidFolder\(|\bkidFolder\([\s\S]*\breadJson\b/;
const readsRawKidData = (source: string) =>
  RAW_KID_READS.some((pattern) => pattern.test(source)) || RAW_JSON_IN_KID_FOLDER.test(source);
const REPOSITORY = /^infrastructure\/[^/]+\/Json\w+Repository\.ts$/;
const RAW_READ_PLACES = [STORAGE, 'infrastructure/persistence/normalize.ts'];

export const RAW_KID_READERS: Record<string, string> = {
  'infrastructure/kids/FileKidStore.ts': "serves the window's read-only data:read channel, which returns whole files",
};

export const KID_FILES_THROUGH_REPOSITORIES = {
  id: 'kid-files-through-repositories',
  why: 'Only repositories and migrations read raw kid data, so every rule about a file sits next to its one reader.',
};

export function checkKidFileReads(mainDir: string, named = RAW_KID_READERS): string[] {
  const owners = new Set(kidDataOwners());
  const allowed = (file: string) =>
    owners.has(file) || REPOSITORY.test(file) || RAW_READ_PLACES.includes(file) || file.startsWith(MIGRATIONS);
  const readers = tsFiles(mainDir).filter((file) => readsRawKidData(fs.readFileSync(path.join(mainDir, file), 'utf8')));
  const open = readers
    .filter((file) => !allowed(file) && !(file in named))
    .map((file) => `${file}: reads raw kid data; read it through a repository (${KID_FILES_THROUGH_REPOSITORIES.id})`);
  const stale = Object.keys(named)
    .filter((file) => !readers.includes(file))
    .map((file) => `${file}: reads no raw kid data any more; remove it from RAW_KID_READERS`);
  return [...open, ...stale];
}

const MCP_DIR = 'presentation/mcp/';
const ZOD_VALUE_IMPORT = /\bimport\s+(?!type\b)[^;]*\bfrom\s*["']zod["']/;
const ZOD_BUILDER = /\bz\.\w+\(/;

// Why: a tool takes the shape its command exports, so a limit exists once and the window and Claude get the same rules.
export function checkMcpShapes(mainDir: string): string[] {
  return tsFiles(mainDir)
    .filter((file) => file.startsWith(MCP_DIR))
    .filter((file) => {
      const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
      return ZOD_VALUE_IMPORT.test(source) || ZOD_BUILDER.test(source);
    })
    .map((file) => `${file}: builds its own zod shapes; take the *Args shape the command or query exports`);
}

export const CONSOLE_WRITERS = ['infrastructure/system/ConsoleLogger.ts'];
const CONSOLE_CALL = /\bconsole\s*\.\s*\w+\s*\(|\bconsole\b(?!\s*\.)/;
const STRINGS = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;

// Why: what goes to the console only is lost in the installed app; everything goes through ILogger (docs/architecture.md, Logging).
export function checkNoConsole(mainDir: string): string[] {
  return tsFiles(mainDir)
    .filter((file) => !CONSOLE_WRITERS.includes(file))
    .flatMap((file) =>
      fs
        .readFileSync(path.join(mainDir, file), 'utf8')
        .replace(STRINGS, '""')
        .split('\n')
        .flatMap((line, i) =>
          CONSOLE_CALL.test(line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, ''))
            ? [`${file}:${i + 1}: uses the console; log through ILogger instead`]
            : [],
        ),
    );
}

const OUTER_LAYER = /^(?:infrastructure|presentation)\//;
const DEFAULT_CONST = /\bconst\s+(DEFAULT_\w+)\s*=/g;
export const OUTER_DEFAULTS: Record<string, string> = {
  'infrastructure/persistence/location.ts': 'DEFAULT_HOME is a path on the computer, no domain rule',
};

// Why: a default is a domain rule; it lives once in domain or application, so a second copy cannot drift.
export function checkDefaultsInCore(mainDir: string, allowed = OUTER_DEFAULTS): string[] {
  return tsFiles(mainDir)
    .filter((file) => OUTER_LAYER.test(file) && !allowed[file])
    .flatMap((file) =>
      maskCode(fs.readFileSync(path.join(mainDir, file), 'utf8'))
        .split('\n')
        .flatMap((line, i) =>
          [...line.matchAll(DEFAULT_CONST)].map(
            ([, name]) =>
              `${file}:${i + 1}: defines ${name}; a default is a domain rule and lives in domain or application. Instead: import it from there`,
          ),
        ),
    );
}

const SILENT_CATCH = /\.catch\(\s*\(\s*\)\s*=>\s*(?:\{\s*\}|0|null|false|undefined|\[\]|''|"")\s*\)|\bcatch\s*\{\s*\}/;
const WHY_LINE = /^\s*(?:\/\/|\/\*+)\s*Why\b/;
const LINES_TO_WHY = 4;

// Why: a swallowed error leaves no trace; it is logged, or a comment above says why it is no error.
export function checkSilentCatches(mainDir: string): string[] {
  return tsFiles(mainDir).flatMap((file) => {
    const lines = fs.readFileSync(path.join(mainDir, file), 'utf8').split('\n');
    return lines.flatMap((line, i) => {
      if (!SILENT_CATCH.test(line)) return [];
      for (let at = i; at >= Math.max(0, i - LINES_TO_WHY); at--) {
        if (at < i && !lines[at].trim()) break;
        if (WHY_LINE.test(lines[at])) return [];
      }
      return [`${file}:${i + 1}: swallows an error; log it (at least warn) or say why above ("// Why silent: …")`];
    });
  });
}

// Why: these files hold the plan and the learning state; their rules (late, progress, secure items) live in queries, so
// the window shows the plan view and the topic stats instead of computing from the raw files.
export const VIEW_ONLY_FILES = ['plan.json', 'goals.json', 'appointments.json', 'days.json', 'learning.json'];
const RAW_READ = /\bibis\s*\.\s*read\s*\(\s*[^,]+,\s*['"]([\w.]+)['"]/g;

function rendererFiles(dir: string, root = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return rendererFiles(full, root);
    return /\.tsx?$/.test(e.name) && !TEST.test(e.name) ? [path.relative(root, full).split(path.sep).join('/')] : [];
  });
}

export function checkRendererReadsViews(rendererDir: string): string[] {
  return rendererFiles(rendererDir).flatMap((file) =>
    [...fs.readFileSync(path.join(rendererDir, file), 'utf8').matchAll(RAW_READ)]
      .map((m) => m[1])
      .filter((name) => VIEW_ONLY_FILES.includes(name))
      .map((name) => `${file}: reads ${name} raw; take the plan view or the topic stats (renderer-reads-views)`),
  );
}

const EVENT_HANDLER_FILE = /^application\/[^/]+\/eventHandlers\/[^/]+\.ts$/;
const AFTER_COMMIT = /\bafterCommit\s*=\s*true\b/;
const ABSTRACTION = /\/abstractions\/(\w+)(?:\.ts)?$/;
const REPOSITORY_PORT = /^I\w+Repository$/;
const HANDLER_PORT = 'IDomainEventHandler';

// Why: ADR-003 lets a before-save handler change other aggregates only, and an after-save handler raise nothing.
export function checkEventHandlerDeps(mainDir: string): string[] {
  return tsFiles(mainDir)
    .filter((file) => EVENT_HANDLER_FILE.test(file))
    .flatMap((file) => {
      const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
      const ports = importSpecifiers(source).flatMap((s) => ABSTRACTION.exec(s)?.[1] ?? []);
      if (AFTER_COMMIT.test(maskCode(source)))
        return ports
          .filter((port) => REPOSITORY_PORT.test(port))
          .map(
            (port) =>
              `${file}: an after-commit handler uses ${port}, but it runs after the save and must not change aggregates or raise events (ADR-003, docs/architecture.md "Domain event handlers"). Instead: change the aggregate in a before-save handler, and keep after-commit handlers to side effects such as starting a job.`,
          );
      return ports
        .filter((port) => port !== HANDLER_PORT && !REPOSITORY_PORT.test(port))
        .map(
          (port) =>
            `${file}: a before-save handler uses ${port}, but it may change other aggregates only through their repositories, so the unit of work saves them and raises their events (ADR-003). Instead: load the aggregate from its I…Repository, or make the side effect an after-commit handler (afterCommit = true).`,
        );
    });
}

const QUERY_FILE = /^application\/[^/]+\/queries\//;
const COMMAND_IMPORT = /(?:^|\/)commands\//;
const WRITE_CALL =
  /\.\s*(save|add|remove|delete|write\w*|append\w*|clear|drop|rename|move|start|cancel|tell|record|commit|load|mark\w*)\s*\(/g;
const LOADING_HELPER = /\b(runningPractice|ownPractice)\s*\(/g;
const QUERY_WHY =
  'a query only reads (CQRS, ADR-002, docs/architecture.md "Rule → check"): queries skip the unit of work, so a write here is unsaved, half saved or raises no event, and a load joins the unit of work of a command running at the same time. Instead: read with read() or peek(), or make it a command';

export function checkQueriesRead(mainDir: string): string[] {
  return tsFiles(mainDir)
    .filter((file) => QUERY_FILE.test(file))
    .flatMap((file) => {
      const source = fs.readFileSync(path.join(mainDir, file), 'utf8');
      const found: string[] = [];
      for (const specifier of importSpecifiers(source)) {
        if (COMMAND_IMPORT.test(specifier)) found.push(`${file}: imports a command (${specifier}); ${QUERY_WHY}.`);
        if (/\/abstractions\/IEventLog(?:\.ts)?$/.test(specifier))
          found.push(`${file}: imports IEventLog; ${QUERY_WHY}.`);
      }
      const lines = maskCode(source).split('\n');
      lines.forEach((line, i) => {
        for (const [, verb] of line.matchAll(WRITE_CALL))
          found.push(`${file}:${i + 1}: calls .${verb}(), a write; ${QUERY_WHY}.`);
        for (const [, helper] of line.matchAll(LOADING_HELPER))
          found.push(`${file}:${i + 1}: calls ${helper}(), which loads for a change; ${QUERY_WHY}.`);
      });
      return found;
    });
}

const IPC_FILE = /^presentation\/ipc\/\w+Channels\.ts$/;
const MCP_FILE = /^presentation\/mcp\/\w+Tools\.ts$/;
const IPC_ENTRY = /\bregister\(\s*['"]([^'"]+)['"]/g;
const MCP_ENTRY = /\btool\(\s*['"]([^'"]+)['"]/g;
const REQUEST_SEND = /\.send\(|\bsendFromWindow\(/g;

function entries(source: string, entry: RegExp): { name: string; body: string }[] {
  const masked = maskCode(source);
  const starts = [...source.matchAll(entry)].filter((m) =>
    masked.startsWith(m[0].slice(0, m[0].indexOf('(') + 1), m.index),
  );
  return starts.map((m, i) => ({ name: m[1], body: masked.slice(m.index, starts[i + 1]?.index ?? masked.length) }));
}

// Why: ADR-002 keeps every choice in a use case, so an IPC channel or an MCP tool only forwards one request.
export function checkOneRequestPerEntry(mainDir: string): string[] {
  return tsFiles(mainDir).flatMap((file) => {
    const entry = IPC_FILE.test(file) ? IPC_ENTRY : MCP_FILE.test(file) ? MCP_ENTRY : null;
    if (!entry) return [];
    const kind = entry === IPC_ENTRY ? 'IPC channel' : 'MCP tool';
    return entries(fs.readFileSync(path.join(mainDir, file), 'utf8'), entry).flatMap(({ name, body }) => {
      const sends = body.match(REQUEST_SEND)?.length ?? 0;
      return sends === 1
        ? []
        : [
            `${file}: the ${kind} ${name} sends ${sends} requests, but it sends exactly one (ADR-002, docs/architecture.md "Senders"). Instead: ${sends ? 'split it into one entry per request, or put the choice into one command' : 'send the command or query that does the work'}.`,
          ];
    });
  });
}

export const MCP_TOOL_TESTS = {
  'talkTools.ts': 'talk.test.ts',
  'practiceTools.ts': 'practice.test.ts',
  'jobTools.ts': 'jobTools.test.ts',
} as const;

// Why: AGENTS.md checks a tool's wiring in its integration test, so a tool that is only listed is never tried.
export function checkMcpToolsTested(mainDir: string, testDir: string): string[] {
  return Object.entries(MCP_TOOL_TESTS).flatMap(([tools, testFile]) => {
    const source = fs.readFileSync(path.join(mainDir, 'presentation', 'mcp', tools), 'utf8');
    const tests = fs.readFileSync(path.join(testDir, testFile), 'utf8');
    return entries(source, MCP_ENTRY)
      .map((e) => e.name)
      .filter((name) => !new RegExp(`\\bcall\\(\\s*['"]${name}['"]`).test(tests))
      .map(
        (name) =>
          `presentation/mcp/${tools}: the MCP tool ${name} is never called in test/${testFile}, but every tool is (AGENTS.md "Claude integration"). Instead: call('${name}', …) there and check its effect or its refusal.`,
      );
  });
}

// Why: infrastructure only transports, stores and starts processes; what the agent is told and the rules of the app
// live in application and domain, so a second agent adapter never has to copy them (ADR-026).
export const INFRASTRUCTURE_TEXTS: Record<string, string> = {
  'infrastructure/agents/claude/claudeProcess.ts':
    'errors of the Claude process for the parents (not installed, does not start)',
  'infrastructure/agents/claude/claudeAsk.ts': 'errors of a Claude call (too slow, cancelled, unknown)',
  'infrastructure/agents/claude/claudeConversation.ts': 'errors of a Claude conversation (turn failed, stopped)',
  'infrastructure/agents/antigravity/agyRun.ts':
    'errors of the agy process for the parents (not installed, not logged in, only on the Mac, no web)',
  'infrastructure/agents/antigravity/agyAsk.ts':
    'errors of an Antigravity call (too slow, cancelled, no JSON, unknown)',
  'infrastructure/agents/antigravity/agyConversation.ts': 'the error when an Antigravity conversation stops',
  'infrastructure/agents/antigravity/agyEvents.ts': 'the error when agy gives none',
  'infrastructure/agents/codex/codexServer.ts': 'errors when Codex does not start (not installed, not starting)',
  'infrastructure/agents/codex/codexRun.ts':
    'errors of the Codex process for the parents (not logged in, only on the Mac, no web, a forbidden tool)',
  'infrastructure/agents/codex/codexAsk.ts': 'errors of a Codex call (too slow, cancelled, no JSON, unknown)',
  'infrastructure/agents/codex/codexConversation.ts': 'the error when a Codex conversation stops',
  'infrastructure/agents/codex/codexEvents.ts': 'the error when Codex gives none',
  'infrastructure/jobs/AgentWork.ts': 'errors when a file is gone or an answer cannot be read',
  'infrastructure/worksheets/worksheetCheck.ts': 'the error when the photo of a sheet is gone',
  'infrastructure/persistence/location.ts': 'errors when the data folder is moved',
  'infrastructure/electron/appMenu.ts': 'labels of the native menu',
  'infrastructure/electron/ElectronShell.ts': 'the button label of the native folder dialog',
  'infrastructure/worksheets/worksheetHtml.ts':
    'print labels of the worksheet the view does not choose (Name, Datum, Code, Lösungsblatt)',
  'infrastructure/setup/toolsEngine.ts': 'follow-up CA 26: the text of the setup terminal window',
  'infrastructure/updates/updates.ts': 'follow-up CA 26: the update messages move to the application',
};

export const SAME_VALUES: Record<string, string> = {
  'infrastructure/content/JsonContentRepository.ts': 'the file names words.json and tasks.json, not the limit kinds',
};

const ORDER_NAME = /\bexport\s+(?:const|function)\s+(\w*(?:_INSTRUCTIONS|_PROMPT|Instructions|Prompt|_RULE))\b/g;
const ORDER_TEXT = /\b(?:you are ibis|use the skill|load the skill|answer with json|the kid\b)/i;
const GERMAN_TEXT = /[äöüÄÖÜ]|\b(?:nicht|ist|du|dein|bitte|Kind|gibt es|schon)\b/;
const STRING_LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const DOMAIN_LIST = /\bexport\s+const\s+(\w+)\s*=\s*\[([^\]]*)\]\s*as\s+const/g;
const LIST_LITERAL = /\[\s*((?:'[^'\n]*'\s*,\s*)+'[^'\n]*'\s*,?\s*)\]/g;

const stringsOf = (list: string) => [...list.matchAll(/'([^'\n]*)'/g)].map((m) => m[1]);
const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');
const withoutComments = (source: string) => source.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

function domainLists(mainDir: string): { name: string; file: string; values: string[] }[] {
  return tsFiles(path.join(mainDir, 'domain')).flatMap((file) =>
    [...fs.readFileSync(path.join(mainDir, 'domain', file), 'utf8').matchAll(DOMAIN_LIST)]
      .map((m) => ({ name: m[1], file: 'domain/' + file, values: stringsOf(m[2]) }))
      .filter((list) => list.values.length > 1),
  );
}

export function checkInfrastructureHoldsNoOrders(
  mainDir: string,
  allowed = INFRASTRUCTURE_TEXTS,
  sameValues = SAME_VALUES,
): string[] {
  const lists = domainLists(mainDir);
  return tsFiles(mainDir)
    .filter((file) => file.startsWith('infrastructure/') && !file.startsWith('infrastructure/persistence/migrations/'))
    .flatMap((file) => {
      const source = withoutComments(fs.readFileSync(path.join(mainDir, file), 'utf8'));
      const texts = [...source.matchAll(STRING_LITERAL)].map((m) => m[0]);
      const found: string[] = [];
      for (const [, name] of source.matchAll(ORDER_NAME))
        found.push(`${file}: defines ${name}; an order to the agent lives in its use case in the application`);
      if (texts.some((t) => ORDER_TEXT.test(t)))
        found.push(`${file}: holds order text for the agent; build it in the use case and render it with the wording`);
      if (!allowed[file] && texts.some((t) => GERMAN_TEXT.test(t)))
        found.push(`${file}: holds text for the kid; it comes from the application or domain`);
      for (const [, list] of source.matchAll(LIST_LITERAL)) {
        const copy = lists.find((l) => sameSet(l.values, stringsOf(list)));
        if (copy && !sameValues[file]) found.push(`${file}: copies ${copy.name} of ${copy.file}; import it`);
      }
      return found;
    });
}

const AGENT_ADAPTERS = 'infrastructure/agents/';

// Why: only an agent adapter starts an agent, so a second agent needs no change outside its adapter (ADR-027).
export const AGENT_PROCESS_EXCEPTIONS: Record<string, string> = {
  'infrastructure/setup/toolsEngine.ts':
    'runs the installers, logins and Python of the setup; what to run comes from IAgentSetup (ADR-032)',
  'infrastructure/system/shellPath.ts': 'reads the PATH of the login shell; starts no agent',
  'infrastructure/skills/SandboxSkillScripts.ts': 'starts a skill script in sandbox-exec; starts no agent (ADR-029)',
};

const CHILD_PROCESS = /^(?:node:)?child_process$/;

export function checkAgentProcesses(mainDir: string, exceptions = AGENT_PROCESS_EXCEPTIONS): string[] {
  return tsFiles(mainDir)
    .filter((file) => !file.startsWith(AGENT_ADAPTERS) && !exceptions[file])
    .filter((file) =>
      importSpecifiers(fs.readFileSync(path.join(mainDir, file), 'utf8')).some((s) => CHILD_PROCESS.test(s)),
    )
    .map(
      (file) =>
        `${file}: imports node:child_process, but only an agent adapter in ${AGENT_ADAPTERS} starts processes (ADR-027). Instead: ask the agent through IAgent, or add the process to an adapter.`,
    );
}

// Why: these are the words of Claude Code's command line; outside the adapter they tie the app to one agent (ADR-027).
const CLAUDE_TOOL_NAMES = ['Read', 'Skill', 'WebSearch', 'WebFetch', 'Bash', 'Glob', 'Grep', 'Write', 'Edit'];
const CLAUDE_ARGUMENT =
  /^--(?:tools|allowedTools|mcp-config|plugin-dir|add-dir|json-schema|setting-sources|strict-mcp-config)$/;
const CLAUDE_MCP_NAME = /\bmcp__\w+/;

export const AGENT_TERM_EXCEPTIONS: Record<string, string> = {};

export function checkAgentTerms(mainDir: string, exceptions = AGENT_TERM_EXCEPTIONS): string[] {
  return tsFiles(mainDir)
    .filter((file) => !file.startsWith(AGENT_ADAPTERS) && !exceptions[file])
    .flatMap((file) => {
      const source = withoutComments(fs.readFileSync(path.join(mainDir, file), 'utf8'));
      const texts = [...source.matchAll(STRING_LITERAL)].map((m) => m[0].slice(1, -1));
      const found = new Set<string>();
      for (const text of texts) {
        if (CLAUDE_TOOL_NAMES.includes(text)) found.add(`the Claude tool name '${text}'`);
        if (CLAUDE_ARGUMENT.test(text)) found.add(`the Claude argument '${text}'`);
        const mcp = CLAUDE_MCP_NAME.exec(text);
        if (mcp) found.add(`the Claude MCP name '${mcp[0]}'`);
        if (text === 'claude' && /\bspawn\s*\(/.test(source)) found.add("a process started as 'claude'");
      }
      return [...found].map(
        (term) =>
          `${file}: holds ${term}, but only an agent adapter in ${AGENT_ADAPTERS} knows Claude's tools and arguments (ADR-027). Instead: say what the call may do with AgentAccess and let the adapter map it.`,
      );
    });
}
