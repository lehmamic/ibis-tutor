import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { MIGRATIONS } from '../src/main/infrastructure/persistence/migrations/index.ts';
import {
  checkClassFiles,
  checkComments,
  checkConventions,
  checkDefaultsInCore,
  checkEventHandlerDeps,
  checkEventHandlers,
  checkEventWriters,
  checkIbisAdapters,
  checkKidFileReads,
  checkKidFolderCallers,
  checkKidPathsOwned,
  checkMcpShapes,
  checkMcpToolsTested,
  checkNoConsole,
  checkOneRequestPerEntry,
  checkOwnersTakePart,
  checkQueriesRead,
  checkRendererReadsViews,
  checkSilentCatches,
  checkUnitOfWork,
  checkUseCaseTests,
  findLogicInViews,
  KID_FILE_OWNERS,
  KID_LOG_OWNERS,
  KID_PATH_OWNERS,
  participantOrder,
  VIEWS_NO_LOGIC,
} from './architecture/conventions.ts';
import {
  AGENT_PROCESS_EXCEPTIONS,
  AGENT_TERM_EXCEPTIONS,
  checkAgentProcesses,
  checkAgentTerms,
  checkInfrastructureHoldsNoOrders,
  INFRASTRUCTURE_TEXTS,
  SAME_VALUES,
} from './architecture/conventions.ts';
import { EXCEPTIONS } from './architecture/exceptions.ts';
import {
  applyExceptions,
  findComments,
  findImports,
  findViolations,
  formatViolations,
  importSpecifiers,
  listSources,
  RULES,
} from './architecture/imports.ts';
import { checkFormatLock, checksum, formatFiles, type FormatLock, readLock } from './architecture/locks.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

const FIXTURES = path.join(import.meta.dirname, 'fixtures', 'architecture');

// Why: a plain line grep cross-checks the scanner: if the scanner masks too much, this fails.
const LINE_IMPORT = /^(?:(?:import|export)\b.*?\bfrom|\}\s*from|import)\s*["']([^"']+)["']/;

const allViolations = async () => [...findViolations(ROOT), ...(await findLogicInViews(ROOT))];

test('the code keeps the layer rules, apart from the exception list', async () => {
  const { open } = applyExceptions(await allViolations(), EXCEPTIONS);
  assert.equal(open.length, 0, `New code breaks a layer rule:\n${formatViolations(open)}`);
});

test('the exception list has no stale entries', async () => {
  const { stale } = applyExceptions(await allViolations(), EXCEPTIONS);
  const list = stale.map((s) => `- [${s.rule}] ${s.entry}`).join('\n');
  assert.equal(
    stale.length,
    0,
    `These entries no longer break their rule, remove them from the exception list:\n${list}`,
  );
});

test('the exception list only names known rules', () => {
  const ids = new Set([...RULES.map((r) => r.id), VIEWS_NO_LOGIC.id]);
  assert.deepEqual(
    Object.keys(EXCEPTIONS).filter((rule) => !ids.has(rule)),
    [],
  );
});

test('every layer rule catches its violation in the fixture tree', () => {
  const found = findViolations(path.join(FIXTURES, 'layers'))
    .map((v) => `${v.rule}: ${v.file}${v.target ? ` -> ${v.target}` : ''}`)
    .sort();
  assert.deepEqual(found, [
    'application-inward: src/main/application/goals/commands/RenameGoal.ts -> electron',
    'application-inward: src/main/application/goals/commands/RenameGoal.ts -> node:fs',
    'application-inward: src/main/application/goals/commands/RenameGoal.ts -> src/main/infrastructure/Files.ts',
    'domain-no-io: src/main/domain/Clock.ts -> node:fs',
    'domain-no-io: src/main/domain/Goal.ts -> path',
    'domain-no-layers: src/main/domain/Goal.ts -> src/main/infrastructure/Files.ts',
    'infrastructure-no-mediator: src/main/infrastructure/Files.ts -> src/main/application/abstractions/Mediator.ts',
    'infrastructure-no-mediator: src/main/infrastructure/Sender.ts -> .send(RenameGoalCommand',
    'infrastructure-no-mediator: src/main/infrastructure/Sender.ts -> mediator.send',
    'infrastructure-no-mediator: src/main/infrastructure/Sender.ts -> src/main/application/goals/commands/RenameGoal.ts',
    'infrastructure-no-presentation: src/main/infrastructure/Files.ts -> src/main/presentation/ipc.ts',
    'main-in-layer: src/main/legacy.ts',
    'no-test-code: src/main/infrastructure/SeededClock.ts -> src/main/domain/Goal.test.ts',
    'no-test-code: src/main/infrastructure/SeededClock.ts -> test/fakes/clock.ts',
    'ports-no-requests: src/main/application/abstractions/IRenamer.ts -> src/main/application/goals/commands/RenameGoal.ts',
    'presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts',
    'presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts',
    'presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts',
    'presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts',
    'presentation-mediator-only: src/main/presentation/ipc.ts -> src/main/application/abstractions/IGoalStore.ts',
    'presentation-mediator-only: src/main/presentation/ipc.ts -> src/main/domain/Topic.ts',
    'presentation-mediator-only: src/main/presentation/ipc.ts -> src/main/infrastructure/Files.ts',
    'presentation-mediator-only: src/main/presentation/jobs/Worker.ts -> src/main/infrastructure/Files.ts',
    'register-only-in-presentation: src/main/application/goals/goalHandlers.ts -> src/main/application/behaviors/createMediator.ts',
    'renderer-contracts-only: src/renderer/src/App.ts -> src/main/domain/Topic.ts',
    'renderer-contracts-only: src/renderer/src/App.ts -> src/shared/types.ts',
    'shared-in-folder: src/shared/types.ts',
    'shared-standalone: src/shared/types.ts -> src/main/domain/Topic.ts',
  ]);
});

test('a shared view that exports a function breaks the rule; types, constant data and tests do not', async () => {
  const found = (await findLogicInViews(path.join(FIXTURES, 'views'))).map(
    (v) => `${v.rule}: ${v.file} -> ${v.target}`,
  );
  assert.deepEqual(found, [
    'views-no-logic: src/shared/views/bad.ts -> enough',
    'views-no-logic: src/shared/views/bad.ts -> sameName',
  ]);
});

test('an exception excuses only its own file and reports stale entries', () => {
  const rule = 'renderer-contracts-only';
  const why = 'test';
  const violations = [
    { rule, file: 'src/renderer/src/Old.tsx', target: 'src/shared/types.ts', why },
    { rule, file: 'src/renderer/src/New.tsx', target: 'src/shared/types.ts', why },
  ];
  const { open, stale } = applyExceptions(violations, {
    [rule]: ['src/renderer/src/Old.tsx', 'src/renderer/src/Moved.tsx'],
  });
  assert.deepEqual(
    open.map((v) => v.file),
    ['src/renderer/src/New.tsx'],
  );
  assert.deepEqual(stale, [{ rule, entry: 'src/renderer/src/Moved.tsx' }]);
});

test('an exception never names an import target', () => {
  const { stale } = applyExceptions(findViolations(path.join(FIXTURES, 'layers')), {
    'renderer-contracts-only': ['src/shared/types.ts'],
  });
  assert.deepEqual(stale, [{ rule: 'renderer-contracts-only', entry: 'src/shared/types.ts' }]);
});

test('the scanner finds every import form and skips comments and strings', () => {
  const source = [
    'import a from "./a.ts";',
    'import type {',
    '  B,',
    '} from "./b.ts";',
    'import * as c from "c";',
    'import d, { e } from "@scope/d/sub";',
    'export * from "./f.ts";',
    'export { g } from "./g.ts";',
    'export type { H } from "./h.ts";',
    'import "./side.ts";',
    'const lazy = () => import("./lazy.ts");',
    '// import x from "./comment.ts";',
    '/* import y from "./block.ts"; */',
    'const url = "https://example.com"; const s = \'import z from "./string.ts"\';',
    "const t = `import w from './template.ts'`;",
    'const r = /[\'"`]/; const meta = import.meta.url;',
  ].join('\n');
  assert.deepEqual(importSpecifiers(source), [
    './a.ts',
    './b.ts',
    'c',
    '@scope/d/sub',
    './f.ts',
    './g.ts',
    './h.ts',
    './side.ts',
    './lazy.ts',
  ]);
});

test('the scanner reads the imported names', () => {
  const source = [
    'import a, { type B, C as D } from "./a.ts";',
    'import * as ns from "./ns.ts";',
    'export { E } from "./e.ts";',
    'export * from "./all.ts";',
    'import "./side.ts";',
    'const lazy = () => import("./lazy.ts");',
  ].join('\n');
  assert.deepEqual(findImports(source), [
    { specifier: './a.ts', names: ['B', 'C', 'default'] },
    { specifier: './ns.ts', names: ['*'] },
    { specifier: './e.ts', names: ['E'] },
    { specifier: './all.ts', names: ['*'] },
    { specifier: './side.ts', names: [] },
    { specifier: './lazy.ts', names: ['*'] },
  ]);
});

test('the scanner finds imports after a regex and after quotes in JSX text', () => {
  const after = (code: string) => importSpecifiers(`${code}\nconst load = () => import("../domain/Topic.ts");`);
  assert.deepEqual(after('const f = (c: string) => { return /`/.test(c); };'), ['../domain/Topic.ts']);
  assert.deepEqual(after("const g = (c: unknown) => typeof /'/;"), ['../domain/Topic.ts']);
  assert.deepEqual(after("const p = <p>Gib's mir</p>;"), ['../domain/Topic.ts']);
  assert.deepEqual(after('const q = <p>A lone ` backtick</p>;'), ['../domain/Topic.ts']);
  assert.deepEqual(after('const url = "https://x";'), ['../domain/Topic.ts']);
  assert.deepEqual(after('const half = total / 2; const rest = 4 / half;'), ['../domain/Topic.ts']);
});

test('the scanner finds every static import a line grep finds in src', () => {
  const missed = listSources(ROOT).flatMap((file) => {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const found = new Set(importSpecifiers(text));
    return text
      .split('\n')
      .map((line) => line.match(LINE_IMPORT)?.[1])
      .filter((specifier): specifier is string => specifier !== undefined && !found.has(specifier))
      .map((specifier) => `${file}: ${specifier}`);
  });
  assert.deepEqual(missed, []);
});

test('use cases follow the naming conventions', async () => {
  assert.deepEqual(await checkConventions(path.join(ROOT, 'src', 'main', 'application')), []);
});

test('the convention check passes a good command and query and fails broken ones', async () => {
  const check = (name: string) => checkConventions(path.join(FIXTURES, 'conventions', name));
  assert.deepEqual(await check('good'), []);
  assert.deepEqual(await check('missing-handler'), [
    'goals/commands/RenameGoal.ts: exports no RenameGoalCommandHandler with a handle method',
  ]);
  assert.deepEqual(await check('missing-schema'), [
    'goals/commands/RenameGoal.ts: RenameGoalCommand.schema is not a zod schema',
  ]);
  assert.deepEqual(await check('not-zod'), [
    'goals/commands/RenameGoal.ts: RenameGoalCommand.schema is not a zod schema',
  ]);
  assert.deepEqual(await check('wrong-name'), [
    'goals/commands/RenameGoal.ts: exports no RenameGoalCommand',
    'goals/commands/RenameGoal.ts: exports no RenameGoalCommandHandler with a handle method',
  ]);
  assert.deepEqual(await check('wrong-request-name'), [
    'goals/commands/RenameGoal.ts: RenameGoalCommand.name must be "RenameGoal"',
  ]);
  assert.deepEqual(await check('wrong-kind'), ['goals/queries/GoalList.ts: GoalListQuery.kind must be "query"']);
  assert.deepEqual(await check('no-entry'), ['goals/commands/RenameGoal: the folder needs RenameGoal.ts or index.ts']);
});

test('every command, query and domain event handler has its test next to it', () => {
  assert.deepEqual(checkUseCaseTests(path.join(ROOT, 'src', 'main', 'application')), []);
});

test('the use case test check finds a missing test file and a folder without a test', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-use-case-tests-'));
  const put = (file: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), '');
  };
  put('goals/commands/AddGoal.ts');
  put('goals/commands/AddGoal.test.ts');
  put('goals/commands/RenameGoal.ts');
  put('goals/queries/GetPlan/index.ts');
  put('goals/eventHandlers/PlanFollows.ts');
  put('goals/planRules.ts');
  assert.deepEqual(checkUseCaseTests(dir).sort(), [
    'goals/commands/RenameGoal.ts: has no RenameGoal.test.ts next to it',
    'goals/eventHandlers/PlanFollows.ts: has no PlanFollows.test.ts next to it',
    'goals/queries/GetPlan: has no test inside',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('commands save and raise their events through the unit of work; each aggregate file has one writer', () => {
  assert.deepEqual(checkUnitOfWork(path.join(ROOT, 'src', 'main')), []);
});

test('every kid file has an owner that exists and writes it', () => {
  for (const [name, owner] of Object.entries(KID_FILE_OWNERS)) {
    const source = fs.readFileSync(path.join(ROOT, 'src', 'main', owner), 'utf8');
    assert.match(source, /\bwriteKidFile\(/, `${owner} owns ${name} but writes no kid file`);
  }
  for (const [where, { owner }] of Object.entries(KID_PATH_OWNERS)) {
    const source = fs.readFileSync(path.join(ROOT, 'src', 'main', owner), 'utf8');
    assert.match(source, /\b(?:writeJson|writeFileAtomic)\(/, `${owner} owns ${where} but writes no file`);
  }
  for (const [where, { owner }] of Object.entries(KID_LOG_OWNERS)) {
    const source = fs.readFileSync(path.join(ROOT, 'src', 'main', owner), 'utf8');
    assert.ok(source.includes(path.basename(where)), `${owner} owns ${where} but never names it`);
  }
});

test('every name joined to the kid folder has an owner, and only the owner uses it', () => {
  assert.deepEqual(checkKidPathsOwned(path.join(ROOT, 'src', 'main')), []);
});

test('the kid path check catches a foreign or unowned join and lets owners, storage and migrations pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-kid-paths-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const join = (...names: string[]) =>
    `const f = path.join(kidFolder(kidId), ${names.map((n) => `'${n}'`).join(', ')});\n`;
  put('infrastructure/jobs/pages.ts', join('material', 'a.pdf'));
  put('infrastructure/worksheets/check.ts', join('worksheets', 'x-scan.jpg'));
  put('infrastructure/ibis/notes.ts', join('notes.jsonl'));
  put('infrastructure/ibis/Episode.ts', join('tutor', 'talk.jsonl'));
  put('infrastructure/material/FileMaterialStore.ts', join('material'));
  put('infrastructure/worksheets/FileWorksheets.ts', join('worksheets'));
  put('infrastructure/ibis/FileJournal.ts', join('journal.jsonl'));
  put('infrastructure/ibis/FileTranscript.ts', join('tutor', 'talk.jsonl'));
  put('infrastructure/practice/FileRunningPractices.ts', join('tutor', 'current.json'));
  put('infrastructure/persistence/storage.ts', join('anything'));
  put('infrastructure/persistence/migrations/009-x.ts', join('old.json'));
  put('infrastructure/ibis/IbisHost.ts', 'const folder = kidFolder(kidId);\n');
  const throughVariable = (...names: string[]) =>
    `const folder = kidFolder(kidId);\nconst f = path.join(folder, ${names.map((n) => `'${n}'`).join(', ')});\n`;
  put('infrastructure/ibis/Episode2.ts', throughVariable('tutor', 'talk.jsonl'));
  put('infrastructure/events/eventFile.ts', throughVariable('events.taking.jsonl'));
  put('infrastructure/jobs/folders.ts', 'const folderName = other();\nconst f = path.join(folderName, "inbox");\n');
  assert.deepEqual(checkKidPathsOwned(dir).sort(), [
    'infrastructure/ibis/Episode.ts: uses tutor/talk.jsonl in the kid folder; only infrastructure/ibis/FileTranscript.ts may',
    'infrastructure/ibis/Episode2.ts: uses tutor/talk.jsonl in the kid folder; only infrastructure/ibis/FileTranscript.ts may',
    'infrastructure/ibis/notes.ts: uses notes.jsonl in the kid folder, which has no owner; add it to the owners in test/architecture/conventions.ts',
    'infrastructure/jobs/pages.ts: uses material/a.pdf in the kid folder; only infrastructure/material/FileMaterialStore.ts may',
    'infrastructure/worksheets/check.ts: uses worksheets/x-scan.jpg in the kid folder; only infrastructure/worksheets/FileWorksheets.ts may',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('only the owners of kid data, storage, migrations and the Claude working folders reference kidFolder', () => {
  assert.deepEqual(checkKidFolderCallers(path.join(ROOT, 'src', 'main')), []);
});

test('the kidFolder caller check catches any other file and lets the allowed ones pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-kid-folder-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const call = 'const folder = kidFolder(kidId);\n';
  put('infrastructure/jobs/pages.ts', call);
  put('presentation/startup/Peek.ts', `const f = path.join(kidFolder(kidId), 'x');\n`);
  put(
    'infrastructure/jobs/Alias.ts',
    `import { kidFolder as home } from '../persistence/storage.ts';\nconst f = path.join(home(kidId), 'x');\n`,
  );
  put('infrastructure/jobs/Homes.ts', 'const homes = ids.map(kidFolder);\n');
  put('infrastructure/jobs/Names.ts', 'const names = kidFolderNames([home]);\n');
  put('infrastructure/events/eventFile.ts', call);
  put('infrastructure/jobs/AgentWork.ts', call);
  put('infrastructure/persistence/storage.ts', call);
  put('infrastructure/persistence/migrations/009-x.ts', call);
  put('infrastructure/jobs/pages.test.ts', call);
  assert.deepEqual(checkKidFolderCallers(dir).sort(), [
    'infrastructure/jobs/Alias.ts: references kidFolder; only the owners of kid data, persistence/storage.ts and the places in CLAUDE_WORKING_FOLDERS may',
    'infrastructure/jobs/Homes.ts: references kidFolder; only the owners of kid data, persistence/storage.ts and the places in CLAUDE_WORKING_FOLDERS may',
    'infrastructure/jobs/pages.ts: references kidFolder; only the owners of kid data, persistence/storage.ts and the places in CLAUDE_WORKING_FOLDERS may',
    'presentation/startup/Peek.ts: references kidFolder; only the owners of kid data, persistence/storage.ts and the places in CLAUDE_WORKING_FOLDERS may',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('only repositories, migrations and the named readers read raw kid files', () => {
  assert.deepEqual(checkKidFileReads(path.join(ROOT, 'src', 'main')), []);
});

test('the raw read check catches a reader that is no repository and a stale named reader', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-raw-reads-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const fromStorage = (name: string) => `import { ${name} } from '../persistence/storage.ts';\n`;
  put('infrastructure/material/MaterialPeek.ts', fromStorage('kidFolder, readKidFile'));
  put('infrastructure/kids/FileKidStore.ts', 'export const read = (id) => storage.readKidFile(id, n, f);\n');
  put('infrastructure/content/Usage.ts', fromStorage('recentSessions'));
  put(
    'infrastructure/content/Open.ts',
    `${fromStorage('kidFolder, readJson')}await readJson(path.join(kidFolder(kidId), 'tutor', 'current.json'), null);\n`,
  );
  put('infrastructure/jobs/Runner.ts', "import { inbox, readJob } from './JsonJobRepository.ts';\n");
  put('infrastructure/jobs/Check.ts', "import { readWorksheet } from '../worksheets/JsonWorksheetRepository.ts';\n");
  put('infrastructure/auth/Access.ts', fromStorage('listKids'));
  put('infrastructure/settings/settings.ts', `${fromStorage('HOME, readJson')}await readJson(FILE(), null);\n`);
  put('infrastructure/content/JsonContentRepository.ts', fromStorage('readKidFile'));
  put('infrastructure/jobs/JsonJobRepository.ts', fromStorage('readKidFile'));
  put('infrastructure/practice/FileRunningPractices.ts', fromStorage('kidFolder, readJson'));
  put('infrastructure/persistence/migrations/003-x.ts', fromStorage('readKidFile'));
  put('infrastructure/persistence/storage.ts', 'export async function readKidFile() {}\n');
  put('application/ibis/learner.ts', 'await deps.record.recentSessions(kidId, 5);\n');
  put('presentation/compositionRoot.ts', '');
  const rule = 'reads raw kid data; read it through a repository (kid-files-through-repositories)';
  assert.deepEqual(
    checkKidFileReads(dir, {
      'infrastructure/kids/FileKidStore.ts': 'the window reads whole files',
      'infrastructure/jobs/Gone.ts': 'gone',
    }).sort(),
    [
      `infrastructure/auth/Access.ts: ${rule}`,
      `infrastructure/content/Open.ts: ${rule}`,
      `infrastructure/content/Usage.ts: ${rule}`,
      `infrastructure/jobs/Check.ts: ${rule}`,
      'infrastructure/jobs/Gone.ts: reads no raw kid data any more; remove it from RAW_KID_READERS',
      `infrastructure/jobs/Runner.ts: ${rule}`,
      `infrastructure/material/MaterialPeek.ts: ${rule}`,
    ],
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the window reads the plan and the learning state only through views', () => {
  assert.deepEqual(checkRendererReadsViews(path.join(ROOT, 'src', 'renderer', 'src')), []);
});

test('the view read check catches a raw read of the plan and lets other files pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-renderer-reads-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put(
    'store.tsx',
    "const plan = await ibis.read(kidId, 'plan.json', []);\nconst p = ibis.read(kidId, 'profile.json', null);\n",
  );
  put('pages/Words.tsx', 'const states = ibis.read(\n  kid.id,\n  "learning.json",\n  {},\n);\n');
  assert.deepEqual(checkRendererReadsViews(dir).sort(), [
    'pages/Words.tsx: reads learning.json raw; take the plan view or the topic stats (renderer-reads-views)',
    'store.tsx: reads plan.json raw; take the plan view or the topic stats (renderer-reads-views)',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the MCP tools build no zod shapes of their own', () => {
  assert.deepEqual(checkMcpShapes(path.join(ROOT, 'src', 'main')), []);
});

test('the MCP shape check catches a zod import and a zod builder, and lets a type import pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-mcp-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('presentation/mcp/toolMaker.ts', "import type { z } from 'zod';\nexport type S = z.ZodRawShape;\n");
  put('presentation/mcp/talkTools.ts', "import { z } from 'zod';\nconst shape = { goalId: z.string() };\n");
  put('presentation/mcp/practiceTools.ts', 'const shape = { n: z.number() };\n');
  put('presentation/ipc/channels.ts', "import { z } from 'zod';\n");
  assert.deepEqual(checkMcpShapes(dir).sort(), [
    'presentation/mcp/practiceTools.ts: builds its own zod shapes; take the *Args shape the command or query exports',
    'presentation/mcp/talkTools.ts: builds its own zod shapes; take the *Args shape the command or query exports',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('every owner of kid data takes part in the unit of work', () => {
  assert.deepEqual(checkOwnersTakePart(path.join(ROOT, 'src', 'main')), []);
});

test('the shared representation library commits first, so its refusal leaves no other file written', () => {
  assert.equal(participantOrder(path.join(ROOT, 'src', 'main'))[0], 'library');
});

test('the participant check catches an owner that is built but no participant', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-participants-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('infrastructure/A.ts', 'export class JsonA {}\n');
  put('infrastructure/B.ts', 'export class JsonB {}\n');
  put('infrastructure/C.ts', 'export class JsonC {}\n');
  put('infrastructure/d.ts', 'export const d = 1;\n');
  put('infrastructure/E.ts', 'export class FileE {}\nexport const shared = new FileE();\n');
  put('infrastructure/F.ts', 'export class FileF {}\nexport const lonely = new FileF();\n');
  put(
    'presentation/compositionRoot.ts',
    "import { shared } from '../infrastructure/E.ts';\nimport { lonely } from '../infrastructure/F.ts';\nconst a = new JsonA();\nconst b = new JsonB();\nconst behaviors = standardBehaviors({\n  participants: [\n    a,\n    shared,\n    afterCommit,\n  ],\n});\n",
  );
  assert.deepEqual(
    checkOwnersTakePart(dir, [
      'infrastructure/A.ts',
      'infrastructure/B.ts',
      'infrastructure/C.ts',
      'infrastructure/d.ts',
      'infrastructure/E.ts',
      'infrastructure/F.ts',
    ]),
    [
      'infrastructure/B.ts: JsonB (b) owns kid data but is not a unit of work participant',
      'infrastructure/C.ts: JsonC is not built in presentation/compositionRoot.ts',
      'infrastructure/d.ts: owns kid data but exports no class',
      'infrastructure/F.ts: FileF (lonely) owns kid data but is not a unit of work participant',
    ],
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the unit of work check catches hand-written events, a skip without reason and a second writer', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-uow-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put(
    'application/goals/commands/A.ts',
    'import type { IEventLog } from "../../abstractions/IEventLog.ts";\nawait this.deps.events.write(kidId, [e]);\n',
  );
  put('application/goals/commands/B.ts', 'export const B = defineCommand()("B", schema, { unitOfWork: false });\n');
  put(
    'application/ibis/commands/C.ts',
    '// shows a form\nexport const C = defineCommand()("C", schema, { unitOfWork: false });\n',
  );
  put(
    'application/ibis/commands/D.ts',
    '// Why no UnitOfWork: only the panel.\nexport const D = defineCommand()("D", schema, { unitOfWork: false });\n',
  );
  put(
    'application/ibis/commands/E.ts',
    '// Why no UnitOfWork: a long statement,\n// the option on its own line.\nexport const E = defineCommand()("E", schema, {\n  unitOfWork: false,\n});\n',
  );
  put(
    'application/ibis/commands/F.ts',
    '// shows a form\nexport const F = defineCommand()("F", schema, {\n  unitOfWork: false,\n});\n',
  );
  put(
    'application/ibis/commands/G.ts',
    '// No UnitOfWork: only the panel.\nexport const G = defineCommand()("G", schema, { unitOfWork: false });\n',
  );
  put(
    'application/behaviors/UnitOfWorkBehavior.ts',
    'import type { IEventLog } from "../abstractions/IEventLog.ts";\nawait this.events.write(kidId, events);\n',
  );
  put('infrastructure/kids/FileKidStore.ts', 'await writeKidFile(kidId, "subjects.json", []);\n');
  put('infrastructure/kids/adultProfile.ts', "await writeKidFile(ADULT_ID, 'profile.json', profile);\n");
  put('infrastructure/jobs/FileJobContent.ts', "await writeKidFile(kidId, 'words.json', words);\n");
  put('infrastructure/content/Retag.ts', 'await writeKidFile(kidId, FILE_NAMES[name], content);\n');
  put('infrastructure/content/JsonContentRepository.ts', 'await writeKidFile(kidId, FILE_NAMES[name], content);\n');
  put('infrastructure/persistence/storage.ts', 'export async function writeKidFile(id, name, content) {}\n');
  put('infrastructure/persistence/migrations/001-x.ts', 'await writeKidFile(kidId, "material.json", []);\n');
  put(
    'infrastructure/worksheets/FileWorksheets.ts',
    "await writeJson(path.join(kidFolder(kidId), 'sessions', name), session);\n",
  );
  put('infrastructure/practice/JsonSessionRepository.ts', 'await writeJson(sessionPath(kidId, file), session);\n');
  put('infrastructure/kids/Sneaky.ts', 'await writeJson(sessionPath(kidId, file), session);\n');
  put('infrastructure/jobs/ClaudeWork.ts', 'await saveJob(kidId, job);\n');
  put('infrastructure/jobs/JsonJobRepository.ts', 'await writeFileAtomic(jobFile(kidId, job.id), text);\n');
  put('infrastructure/persistence/migrations/002-x.ts', 'await saveJob(kidId, job);\n');
  put('infrastructure/jobs/Inbox.ts', "await writeJson(path.join(kidFolder(kidId), 'inbox', name), job);\n");
  put('infrastructure/jobs/Check.ts', 'await writeWorksheet(kidId, sheet);\n');
  put('infrastructure/worksheets/JsonWorksheetRepository.ts', 'await writeJson(worksheetFile(kidId, id), sheet);\n');
  put('infrastructure/content/Practice.ts', "await fs.rm(path.join(kidFolder(kidId), 'tutor', 'alone.json'));\n");
  put('infrastructure/content/Ibis.ts', "await writeJson(path.join(kidFolder(kidId), 'tutor', 'current.json'), p);\n");
  put(
    'infrastructure/content/Talk.ts',
    "await appendDurable(path.join(kidFolder(kidId), 'tutor', 'talk.jsonl'), t);\n",
  );
  put('infrastructure/practice/FileRunningPractices.ts', 'await writeJson(practiceFile(kidId, kind), state);\n');
  put('infrastructure/worksheets/PrintNow.ts', 'await fs.writeFile(worksheetPdf(kidId, sheet.id), pdf);\n');
  put(
    'infrastructure/worksheets/ScanNow.ts',
    "await writeFileAtomic(path.join(folder(kidId), sheetId + '-scan.jpg'), bytes);\n",
  );
  put('infrastructure/material/UploadNow.ts', "await fs.writeFile(path.join(kidFolder(kidId), 'material', n), b);\n");
  assert.deepEqual(checkUnitOfWork(dir).sort(), [
    'application/goals/commands/A.ts: uses IEventLog; events go through the unit of work (raise them on an aggregate)',
    'application/goals/commands/A.ts: writes events by hand; raise them on an aggregate',
    "application/goals/commands/B.ts: skips the unit of work; only Ibis' own commands may (application/ibis/commands/)",
    'application/ibis/commands/C.ts: skips the unit of work without a comment above that says why ("// Why no UnitOfWork: …")',
    'application/ibis/commands/F.ts: skips the unit of work without a comment above that says why ("// Why no UnitOfWork: …")',
    'application/ibis/commands/G.ts: skips the unit of work without a comment above that says why ("// Why no UnitOfWork: …")',
    'infrastructure/content/Ibis.ts: writes tutor/current.json; only infrastructure/practice/FileRunningPractices.ts may',
    'infrastructure/content/Practice.ts: writes tutor/alone.json; only infrastructure/practice/FileRunningPractices.ts may',
    'infrastructure/content/Retag.ts: writes a kid file; only the repository that owns it may (KID_FILE_OWNERS)',
    'infrastructure/jobs/Check.ts: writes worksheets/ws-*.json; only infrastructure/worksheets/JsonWorksheetRepository.ts may',
    'infrastructure/jobs/ClaudeWork.ts: writes into inbox/; only infrastructure/jobs/JsonJobRepository.ts may',
    'infrastructure/jobs/FileJobContent.ts: writes words.json; only infrastructure/content/JsonContentRepository.ts may',
    'infrastructure/jobs/Inbox.ts: writes into inbox/; only infrastructure/jobs/JsonJobRepository.ts may',
    'infrastructure/kids/FileKidStore.ts: writes subjects.json; only infrastructure/persistence/JsonSubjectRepository.ts may',
    'infrastructure/kids/Sneaky.ts: writes into sessions/; only infrastructure/practice/JsonSessionRepository.ts may',
    'infrastructure/kids/adultProfile.ts: writes profile.json; only infrastructure/practice/JsonProgressRepository.ts may',
    'infrastructure/material/UploadNow.ts: writes into material/; only infrastructure/material/FileMaterialStore.ts may',
    'infrastructure/worksheets/FileWorksheets.ts: writes into sessions/; only infrastructure/practice/JsonSessionRepository.ts may',
    'infrastructure/worksheets/PrintNow.ts: writes worksheets/*.pdf; only infrastructure/worksheets/FileWorksheets.ts may',
    'infrastructure/worksheets/ScanNow.ts: writes worksheets/*-scan.*; only infrastructure/worksheets/FileWorksheets.ts may',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('only the unit of work and the places ADR-009 allows write events', () => {
  assert.deepEqual(checkEventWriters(path.join(ROOT, 'src', 'main')), []);
});

test('the event writer check catches hand-written events and lets the allowed places pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-events-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('infrastructure/jobs/ClaudeWork.ts', "await eventLog.tell(kidId, { type: 'MaterialRead' });\n");
  put('infrastructure/ibis/PracticeEpisode.ts', 'await eventLog.requeue(kidId, text);\n');
  put('application/goals/commands/A.ts', 'await this.deps.events.write(kidId, [e]);\n');
  put('presentation/x.ts', 'await pushEvent(kidId, text);\n');
  put('application/conversation/IbisHost.ts', 'this.deps.events.tell(this.kidId, away);\n');
  put('application/conversation/PracticeEpisode.ts', 'await this.deps.events.requeue(kidId, text);\n');
  put('infrastructure/events/JsonlEventLog.ts', 'await saveEvent(kidId, text);\n');
  put('application/behaviors/UnitOfWorkBehavior.ts', 'await this.events.write(kidId, events);\n');
  put('infrastructure/jobs/Sneaky.ts', "import { eventLog as log } from '../events/JsonlEventLog.ts';\n");
  put('presentation/compositionRoot.ts', "import { eventLog } from '../infrastructure/events/JsonlEventLog.ts';\n");
  assert.deepEqual(checkEventWriters(dir).sort(), [
    'application/conversation/PracticeEpisode.ts: writes events by hand; raise them on an aggregate (ADR-003, ADR-009)',
    'application/goals/commands/A.ts: writes events by hand; raise them on an aggregate (ADR-003, ADR-009)',
    'infrastructure/ibis/PracticeEpisode.ts: writes events by hand; raise them on an aggregate (ADR-003, ADR-009)',
    'infrastructure/jobs/ClaudeWork.ts: writes events by hand; raise them on an aggregate (ADR-003, ADR-009)',
    'infrastructure/jobs/Sneaky.ts: imports the event log; only the unit of work and the places ADR-009 allows may (ADR-003)',
    'presentation/x.ts: writes events by hand; raise them on an aggregate (ADR-003, ADR-009)',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the Ibis episodes are adapters: no kid data, no use cases, no global mediator', () => {
  assert.deepEqual(checkIbisAdapters(path.join(ROOT, 'src', 'main')), []);
});

test('the Ibis adapter check catches raw reads, use cases in an episode and a global mediator', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-adapters-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('infrastructure/ibis/PracticeEpisode.ts', "const tasks = await readKidFile(kidId, 'tasks.json', []);\n");
  put(
    'infrastructure/ibis/IbisHost.ts',
    "import { ShowTaskCommand } from '../../application/ibis/commands/ShowTask.ts';\n",
  );
  put('infrastructure/ibis/TalkEpisode.ts', "import { useMediator } from '../system/mediator.ts';\n");
  put('infrastructure/ibis/IbisServer.ts', 'export class IbisServer {}\n');
  put('infrastructure/jobs/Reader.ts', "export const readTopics = () => readKidFile(kidId, 'topics.json', []);\n");
  put('infrastructure/ibis/Recall.ts', 'const notes = await readLines(journalFile(kidId));\n');
  put(
    'application/conversation/IbisHost.ts',
    "import { HandOverIbisEventsCommand } from '../ibis/commands/HandOverIbisEvents.ts';\n",
  );
  put('infrastructure/ibis/FileJournal.ts', 'const notes = await readLines(journalFile(kidId));\n');
  assert.deepEqual(checkIbisAdapters(dir).sort(), [
    'application/conversation/IbisHost.ts: uses a command or query; an episode is only an adapter',
    'infrastructure/ibis/IbisHost.ts: uses a command or query; an episode is only an adapter',
    "infrastructure/ibis/PracticeEpisode.ts: reads the kid's data; the Ibis use cases read through repositories",
    "infrastructure/ibis/Recall.ts: reads the kid's data; the Ibis use cases read through repositories",
    'infrastructure/ibis/TalkEpisode.ts: sends requests through a global mediator; return them to the caller',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the code has no comments apart from why comments and tool directives', () => {
  assert.deepEqual(checkComments(ROOT), []);
});

test('the comment check catches what and how comments and lets why comments and tool directives pass', () => {
  const found = checkComments(path.join(FIXTURES, 'comments'), ['src']).map((p) => p.replace(/ \(no comments.*$/, ''));
  assert.deepEqual(found, [
    'src/bad.tsx:1: // Adds two numbers.',
    'src/bad.tsx:2: /** The sum of a and b. */',
    'src/bad.tsx:3: // add them',
    'src/bad.tsx:6: /* the total */',
    'src/bad.tsx:11: // but a gap ends it',
    'src/bad.tsx:13: /* the label */',
    'src/bad.tsx:14: /* after a closing tag */',
    'src/bad.tsx:23: // but not for a third',
  ]);
});

test('the comment scanner tells comments from strings, regex and template literals', () => {
  const text = [
    "const url = 'https://example.org'; // one",
    'const re = /\\/*x/;',
    'const t = `/* not a comment ${"//"} */`;',
    '/* two',
    '   lines */ const a = 1;',
  ].join('\n');
  assert.deepEqual(findComments(text), [
    { line: 1, ownLine: false, text: '// one' },
    { line: 4, ownLine: true, text: '/* two\n   lines */' },
  ]);
});

test('domain event handlers live in application/<aggregate>/eventHandlers/', () => {
  const { handlers, problems } = checkEventHandlers(path.join(ROOT, 'src', 'main'));
  assert.deepEqual(problems, []);
  assert.ok(
    handlers.includes('GoalsFollowTopicMerge') && handlers.includes('ContentFollowsTopicMerge'),
    `found ${handlers.join(', ')}`,
  );
});

test('the event handler check catches a misplaced handler and a file that is no handler', () => {
  const check = (name: string) => checkEventHandlers(path.join(FIXTURES, 'eventHandlers', name)).problems;
  assert.deepEqual(check('good'), []);
  assert.deepEqual(check('misplaced'), [
    'application/topics/commands/GoalsFollowTopicMerge.ts: GoalsFollowTopicMerge implements IDomainEventHandler but is not in application/<aggregate>/eventHandlers/',
  ]);
  assert.deepEqual(check('not-a-handler'), [
    'application/topics/eventHandlers/helper.ts: lives in eventHandlers/ but implements no IDomainEventHandler',
  ]);
});

test('index.ts writes no event sentence of its own any more', () => {
  const source = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'main', 'index.ts'), 'utf8');
  assert.doesNotMatch(source, /pushEvent/);
});

test('a file with a class is named like the class', () => {
  assert.deepEqual(checkClassFiles(path.join(ROOT, 'src')), []);
});

test('the class name check catches a misnamed file and a use case with a foreign handler', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-classes-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('main/infrastructure/ibis/IbisHost.ts', 'export class IbisHost {}\n');
  put('main/infrastructure/ibis/host.ts', 'export class IbisHost {}\n');
  put('main/domain/Entity.ts', 'export abstract class Entity {}\n');
  put('main/domain/helpers.ts', 'export const x = 1;\n');
  put('main/domain/Two.ts', 'export class One {}\nexport class Two {}\n');
  put('main/domain/Goal.test.ts', 'class Fake {}\n');
  put('renderer/src/Boundary.tsx', 'export class ErrorBoundary {}\n');
  put('main/application/goals/commands/AddGoal.ts', 'export class AddGoalCommandHandler {}\n');
  put('main/application/goals/queries/GetPlan.ts', 'export class GetPlanQueryHandler {}\n');
  put('main/application/goals/commands/RenameGoal.ts', 'export class GoalRenamer {}\n');
  put('main/application/goals/commands/MergeGoals/index.ts', 'export class MergeGoalsCommandHandler {}\n');
  put('main/application/goals/commands/MergeGoals/merge.ts', 'export class Merger {}\n');
  assert.deepEqual(checkClassFiles(dir).sort(), [
    'main/application/goals/commands/MergeGoals/merge.ts: holds the class Merger, so the file must be called Merger.ts (one class per file, named like the class, so it is found by its name: ADR-007)',
    'main/application/goals/commands/RenameGoal.ts: a use case file holds its handler, so its class must be called RenameGoalCommandHandler, not GoalRenamer (one class per file, named like the use case: ADR-007, ADR-001)',
    'main/infrastructure/ibis/host.ts: holds the class IbisHost, so the file must be called IbisHost.ts (one class per file, named like the class, so it is found by its name: ADR-007)',
    'renderer/src/Boundary.tsx: holds the class ErrorBoundary, so the file must be called ErrorBoundary.tsx (one class per file, named like the class, so it is found by its name: ADR-007)',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('src/main writes to the console only through the console logger', () => {
  assert.deepEqual(checkNoConsole(path.join(ROOT, 'src', 'main')), []);
});

test('defaults live only in domain and application', () => {
  assert.deepEqual(checkDefaultsInCore(path.join(ROOT, 'src', 'main')), []);
});

test('the default check catches a default in infrastructure and presentation, and lets the core and listed files pass', () => {
  const { dir, put, done } = tempTree('ibis-defaults-');
  put('infrastructure/catalogs/JsonPlanSettings.ts', 'const DEFAULT_MAX_MINUTES = 30;\n');
  put('presentation/compositionRoot.ts', "const x = 1;\nexport const DEFAULT_TEXT = 'x';\n");
  put('infrastructure/persistence/location.ts', "export const DEFAULT_HOME = '/home';\n");
  put('domain/kids/KidProfile.ts', 'export const DEFAULT_MINUTES = 30;\n');
  put('infrastructure/kids/adult.ts', "const note = 'const DEFAULT_AGE = 30';\n");
  const found = checkDefaultsInCore(dir);
  assert.deepEqual(found.map((p) => p.replace(/; a default is.*$/, '')).sort(), [
    'infrastructure/catalogs/JsonPlanSettings.ts:1: defines DEFAULT_MAX_MINUTES',
    'presentation/compositionRoot.ts:2: defines DEFAULT_TEXT',
  ]);
  done();
});

test('the console check catches a console call and skips comments, strings and the console logger', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-console-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put('infrastructure/jobs/ClaudeWork.ts', "const a = 1;\nconsole.error('[jobs]', e);\n");
  put('infrastructure/updates/updateEngine.ts', 'autoUpdater.logger = console;\n');
  put('infrastructure/ok.ts', "// console.log('old')\nconst s = 'console.log(x)';\nconst t = `console.warn()`;\n");
  put('infrastructure/system/ConsoleLogger.ts', 'console.error(text);\n');
  put('infrastructure/system/ConsoleLogger.test.ts', 'console.log(1);\n');
  assert.deepEqual(checkNoConsole(dir).sort(), [
    'infrastructure/jobs/ClaudeWork.ts:2: uses the console; log through ILogger instead',
    'infrastructure/updates/updateEngine.ts:1: uses the console; log through ILogger instead',
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('src/main swallows no error without a log entry or a why comment', () => {
  assert.deepEqual(checkSilentCatches(path.join(ROOT, 'src', 'main')), []);
});

test('the silent catch check catches a swallowed error and lets logged ones and why comments pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-catch-'));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put(
    'presentation/compositionRoot.ts',
    [
      'await installPlugin(root).catch(() => {});',
      'await toJournal(kidId).catch(() => 0);',
      'try { a(); } catch {}',
      '',
      '// Why silent: the caller handles it.',
      'queue = run.catch(() => {});',
      '',
      "await save().catch((e) => logger.warn('updates', 'x', {}, e));",
    ].join('\n'),
  );
  put('infrastructure/x.test.ts', 'await a().catch(() => {});\n');
  assert.deepEqual(
    checkSilentCatches(dir).map((p) => p.split(': swallows')[0]),
    ['presentation/compositionRoot.ts:1', 'presentation/compositionRoot.ts:2', 'presentation/compositionRoot.ts:3'],
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

function tempTree(prefix: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  return { dir, put, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

const short = (problems: string[]) => problems.map((p) => p.replace(/ \(ADR.*$|, but .*$/, '')).sort();

test('domain event handlers use only repositories before the save and none after it', () => {
  assert.deepEqual(checkEventHandlerDeps(path.join(ROOT, 'src', 'main')), []);
});

test('the event handler dependency check catches a port before the save and a repository after it', () => {
  const { dir, put, done } = tempTree('ibis-handler-deps-');
  const header = (ports: string[]) =>
    ports.map((p) => `import type { ${p} } from '../../abstractions/${p}.ts';\n`).join('');
  put(
    'application/topics/eventHandlers/Good.ts',
    header(['IDomainEventHandler', 'IGoalRepository']) + 'export class Good {}\n',
  );
  put(
    'application/topics/eventHandlers/Tells.ts',
    header(['IDomainEventHandler', 'IGoalRepository', 'IWindow']) + 'export class Tells {}\n',
  );
  put(
    'application/jobs/eventHandlers/Starts.ts',
    header(['IDomainEventHandler', 'IJobs']) + 'export class Starts {\n  readonly afterCommit = true;\n}\n',
  );
  put(
    'application/jobs/eventHandlers/Saves.ts',
    header(['IDomainEventHandler', 'IJobRepository']) + 'export class Saves {\n  readonly afterCommit = true;\n}\n',
  );
  const found = checkEventHandlerDeps(dir);
  assert.deepEqual(short(found), [
    'application/jobs/eventHandlers/Saves.ts: an after-commit handler uses IJobRepository',
    'application/topics/eventHandlers/Tells.ts: a before-save handler uses IWindow',
  ]);
  assert.ok(found.every((p) => / Instead: /.test(p)));
  done();
});

test('queries only read: no command import, no event log, no write call', () => {
  assert.deepEqual(checkQueriesRead(path.join(ROOT, 'src', 'main')), []);
});

test('the query check catches a write, a load, a mark, a loading helper, a command import and the event log, and lets reads pass', () => {
  const { dir, put, done } = tempTree('ibis-queries-');
  put(
    'application/talk/queries/GetTalkOverview.ts',
    "const talk = await this.deps.talks.read(kidId);\nawait this.deps.talks.remove(kidId, old);\nconst note = 'save(x)'; // .save(\n",
  );
  put(
    'application/ibis/queries/ListRound.ts',
    "const practice = await this.deps.practices.load(kidId, 'ibis');\npractice.markListed(ids);\nconst own = await runningPractice(this.deps, token, kidId);\nconst seen = await peekRunningPractice(this.deps, token, kidId);\n",
  );
  put('application/jobs/queries/GetPrompt.ts', "import { JOB_ID } from '../commands/ApproveJob.ts';\n");
  put('application/goals/queries/GetPlan.ts', "import type { IEventLog } from '../../abstractions/IEventLog.ts';\n");
  put(
    'application/topics/queries/GetTopicStats.ts',
    "import { JOB_ID } from '../../jobs/jobSchemas.ts';\nconst seen = new Map();\nseen.set(a, b);\nconst all = await this.deps.topics.read(kidId);\n",
  );
  put('application/topics/commands/AddTopic.ts', 'await this.deps.topics.save(kidId, book);\n');
  const found = checkQueriesRead(dir);
  assert.deepEqual(found.map((p) => p.replace(/; a query only reads.*$/, '')).sort(), [
    'application/goals/queries/GetPlan.ts: imports IEventLog',
    'application/ibis/queries/ListRound.ts:1: calls .load(), a write',
    'application/ibis/queries/ListRound.ts:2: calls .markListed(), a write',
    'application/ibis/queries/ListRound.ts:3: calls runningPractice(), which loads for a change',
    'application/jobs/queries/GetPrompt.ts: imports a command (../commands/ApproveJob.ts)',
    'application/talk/queries/GetTalkOverview.ts:2: calls .remove(), a write',
  ]);
  assert.ok(found.every((p) => / Instead: read with read\(\) or peek\(\), or make it a command\.$/.test(p)));
  done();
});

test('every IPC channel and MCP tool sends exactly one request', () => {
  assert.deepEqual(checkOneRequestPerEntry(path.join(ROOT, 'src', 'main')), []);
});

test('the one request check catches a channel with two requests and a tool with none, and lets one pass', () => {
  const { dir, put, done } = tempTree('ibis-one-request-');
  put(
    'presentation/ipc/topicChannels.ts',
    [
      "register('topics:add', (kidId, name) => mediator.send(AddTopicCommand, { kidId, name }));",
      "register('topics:update', (kidId, change) => {",
      "  // register('topics:x', () => mediator.send(X));",
      '  return change.name',
      '    ? mediator.send(RenameTopicCommand, { kidId })',
      '    : mediator.send(SetTopicStatusCommand, { kidId });',
      '});',
      "register('topics:save', (kidId, v) => sendFromWindow(mediator, SaveCommand, fields(v)));",
    ].join('\n'),
  );
  put(
    'presentation/mcp/talkTools.ts',
    [
      "tool('say', 'Say it.', sayArgs, (a) => ibis.send(TalkSayCommand, { ...a, ...own }));",
      "tool('ping', 'Ping.', {}, () => 'pong');",
    ].join('\n'),
  );
  put('presentation/mcp/toolMaker.ts', "tool('x', 'y', {}, () => 1);\n");
  const found = checkOneRequestPerEntry(dir);
  assert.deepEqual(short(found), [
    'presentation/ipc/topicChannels.ts: the IPC channel topics:update sends 2 requests',
    'presentation/mcp/talkTools.ts: the MCP tool ping sends 0 requests',
  ]);
  assert.ok(found.every((p) => / Instead: /.test(p)));
  done();
});

test('every MCP tool is called in its integration test', () => {
  assert.deepEqual(checkMcpToolsTested(path.join(ROOT, 'src', 'main'), path.join(ROOT, 'test')), []);
});

test('the MCP tool test check catches a tool that is only listed and lets a called one pass', () => {
  const { dir, put, done } = tempTree('ibis-tool-tests-');
  put(
    'src/presentation/mcp/talkTools.ts',
    "tool('say', 'Say.', a, run);\ntool(\n  'note',\n  'Note.',\n  a,\n  run,\n);\n",
  );
  put('src/presentation/mcp/practiceTools.ts', "tool('show_task', 'Show.', a, run);\n");
  put('test/talk.test.ts', "await call('say', { text: 'Hallo' });\nassert.ok(names.includes('note'));\n");
  put('test/practice.test.ts', "await call(\n  'show_task', { taskId: 't-1' });\n");
  put(
    'src/presentation/mcp/jobTools.ts',
    "tool('find_representations', 'Find.', a, run);\ntool('draw_representation', 'Draw.', a, run);\n",
  );
  put('test/jobTools.test.ts', "await call('find_representations', { words: [] });\n");
  const found = checkMcpToolsTested(path.join(dir, 'src'), path.join(dir, 'test'));
  assert.deepEqual(short(found), [
    'presentation/mcp/jobTools.ts: the MCP tool draw_representation is never called in test/jobTools.test.ts',
    'presentation/mcp/talkTools.ts: the MCP tool note is never called in test/talk.test.ts',
  ]);
  assert.ok(found.some((f) => /Instead: call\('note', …\)/.test(f)));
  done();
});

const FORMAT_LOCK = 'test/architecture/formats.lock.json';

test('the stored shapes match the format lock, and the lock knows every migration', () => {
  const lock = readLock<FormatLock>(path.join(ROOT, FORMAT_LOCK));
  assert.deepEqual(checkFormatLock(ROOT, lock, MIGRATIONS.length, FORMAT_LOCK), []);
  assert.deepEqual(
    Object.keys(lock.files).sort(),
    formatFiles(ROOT),
    `every src/main/domain/<area>/types.ts is in ${FORMAT_LOCK}; add a new one with its checksum`,
  );
});

test('the format lock catches a changed shape, a missing file and a new migration, and lets an unchanged file pass', () => {
  const { dir, put, done } = tempTree('ibis-formats-');
  put('src/main/domain/goals/types.ts', 'export type Goal = { id: string };\n');
  put('src/main/domain/topics/types.ts', 'export type Topic = { id: string; name: string };\n');
  const lock: FormatLock = {
    version: 9,
    files: {
      'src/main/domain/goals/types.ts': checksum('export type Goal = { id: string };\n'),
      'src/main/domain/topics/types.ts': checksum('export type Topic = { id: string };\n'),
      'src/main/domain/old/types.ts': checksum('x'),
    },
  };
  assert.deepEqual(formatFiles(dir), ['src/main/domain/goals/types.ts', 'src/main/domain/topics/types.ts']);
  const found = checkFormatLock(dir, lock, 10, 'lock.json');
  assert.deepEqual(
    found.map((p) => p.replace(/\. .*$/s, '')),
    [
      'lock.json: version is 9, but there are 10 migrations',
      'src/main/domain/topics/types.ts: the stored shapes changed',
      'src/main/domain/old/types.ts: is in lock.json but gone',
    ],
  );
  assert.match(found[1], /Instead: if a stored shape changed, add migration v11/);
  assert.deepEqual(
    checkFormatLock(
      dir,
      { version: 10, files: { 'src/main/domain/goals/types.ts': lock.files['src/main/domain/goals/types.ts'] } },
      10,
      'lock.json',
    ),
    [],
  );
  done();
});

test('infrastructure holds no agent orders, no text for the kid and no copy of a domain list', () => {
  const main = path.join(ROOT, 'src', 'main');
  assert.deepEqual(checkInfrastructureHoldsNoOrders(main), []);
  for (const file of [...Object.keys(INFRASTRUCTURE_TEXTS), ...Object.keys(SAME_VALUES)])
    assert.ok(fs.existsSync(path.join(main, file)), `${file} is listed as an exception but does not exist`);
});

test('the order check catches an order, a text for the kid and a copied domain list, and lets the listed files pass', () => {
  const { dir, put, done } = tempTree('ibis-orders-');
  put('domain/topics/types.ts', "export const LEVELS = ['known', 'unsure', 'new'] as const;\n");
  put(
    'infrastructure/jobs/prompts.ts',
    "export const LESSON_INSTRUCTIONS = 'You write one lesson. Use the skill lesson.';\n",
  );
  put('infrastructure/ibis/talk.ts', 'const greet = `[app] Greet the kid in one sentence.`;\n');
  put('infrastructure/ibis/pause.ts', "const PAUSE = 'Ibis kann gerade nicht antworten.';\n");
  put('infrastructure/persistence/normalize.ts', "const RATINGS = new Set(['new', 'known', 'unsure']);\n");
  put('infrastructure/electron/menu.ts', "const label = 'Über Ibis Tutor';\n");
  put('infrastructure/persistence/migrations/009-x.ts', "const old = 'Kind nicht gefunden';\n");
  put('infrastructure/agents/claude/claudeAsk.ts', "// Why: the kid never sees this.\nconst ok = 'ready';\n");
  assert.deepEqual(
    checkInfrastructureHoldsNoOrders(dir, { 'infrastructure/electron/menu.ts': 'menu labels' }, {}).sort(),
    [
      'infrastructure/ibis/pause.ts: holds text for the kid; it comes from the application or domain',
      'infrastructure/ibis/talk.ts: holds order text for the agent; build it in the use case and render it with the wording',
      'infrastructure/jobs/prompts.ts: defines LESSON_INSTRUCTIONS; an order to the agent lives in its use case in the application',
      'infrastructure/jobs/prompts.ts: holds order text for the agent; build it in the use case and render it with the wording',
      'infrastructure/persistence/normalize.ts: copies LEVELS of domain/topics/types.ts; import it',
    ],
  );
  done();
});

test('only an agent adapter starts processes and knows Claude tool names and arguments', () => {
  const main = path.join(ROOT, 'src', 'main');
  assert.deepEqual(checkAgentProcesses(main), []);
  assert.deepEqual(checkAgentTerms(main), []);
  for (const file of [...Object.keys(AGENT_PROCESS_EXCEPTIONS), ...Object.keys(AGENT_TERM_EXCEPTIONS)])
    assert.ok(fs.existsSync(path.join(main, file)), `${file} is listed as an exception but does not exist`);
});

test('the agent checks catch a process, a tool name, an argument and an MCP name outside the adapter', () => {
  const { dir, put, done } = tempTree('ibis-agents-');
  put(
    'infrastructure/agents/claude/claudeAsk.ts',
    "import { spawn } from 'node:child_process';\nspawn('claude', ['--tools', 'Read']);\n",
  );
  put('infrastructure/jobs/Work.ts', "import { spawn } from 'child_process';\nspawn('claude', []);\n");
  put('infrastructure/jobs/Tools.ts', "export const TOOLS = ['Read', 'Skill'];\n");
  put('infrastructure/ibis/Sessions.ts', "const allowed = ['--allowedTools', 'mcp__ibis__draw'];\n");
  put('application/notes.ts', "// Why: Claude reads the 'Read' file.\nconst word = 'Reading';\n");
  assert.deepEqual(short(checkAgentProcesses(dir, {})), ['infrastructure/jobs/Work.ts: imports node:child_process']);
  assert.deepEqual(
    checkAgentTerms(dir, {})
      .map((p) => p.replace(/, but .*$/, ''))
      .sort(),
    [
      "infrastructure/ibis/Sessions.ts: holds the Claude MCP name 'mcp__ibis__draw'",
      "infrastructure/ibis/Sessions.ts: holds the Claude argument '--allowedTools'",
      "infrastructure/jobs/Tools.ts: holds the Claude tool name 'Read'",
      "infrastructure/jobs/Tools.ts: holds the Claude tool name 'Skill'",
      "infrastructure/jobs/Work.ts: holds a process started as 'claude'",
    ].sort(),
  );
  done();
});
