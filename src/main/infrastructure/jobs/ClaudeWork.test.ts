import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Job } from '../../../shared/views/material.ts';
import { AVATAR_TIME_LIMIT_SECONDS } from '../../../shared/views/setup.ts';
import type { ClaudeReply, ClaudeTask } from '../../application/abstractions/IClaudeRunner.ts';
import type { JobListener, MaterialPrompt, SheetToRead } from '../../application/abstractions/IClaudeWork.ts';
import type { JobActivity } from '../../domain/material/jobProgress.ts';

await useTempIbisHome('ibis-claude-work-');
const storage = await import('../persistence/storage.ts');
const { ClaudeWork, UNREADABLE_RESULT } = await import('./ClaudeWork.ts');
const { MemoryLogger } = await import('../../../../test/fakes/MemoryLogger.ts');
const { KidError } = await import('../../domain/KidError.ts');
const { avatarOrder } = await import('../../application/kids/commands/DrawAvatar.ts');
const { exercisesOrder } = await import('../../application/jobs/queries/GetExercisesPrompt.ts');
const { materialOrder } = await import('../../application/jobs/queries/GetMaterialPrompt.ts');
const { revisionOrder } = await import('../../application/jobs/queries/GetRevisionPrompt.ts');
const { sourceSearchOrder } = await import('../../application/sources/queries/GetSourceSearchPrompt.ts');
const { worksheetCheckOrder } = await import('../../application/worksheets/queries/GetWorksheetCheckPrompt.ts');
const { diagnosisOrder } = await import('../../application/worksheets/queries/GetSheetDiagnosisPrompt.ts');

function claudeWork(answer: (task: ClaudeTask) => Promise<ClaudeReply>) {
  const asked: ClaudeTask[] = [];
  const logger = new MemoryLogger();
  const work = new ClaudeWork({ claude: { ask: (task) => (asked.push(task), answer(task)) }, logger });
  return { work, asked, logger };
}

function listening() {
  const steps: string[] = [];
  const listener: JobListener = {
    signal: new AbortController().signal,
    record: async (activity: JobActivity) => void steps.push(activity.type),
  };
  return { listener, steps };
}

const job = (over: Partial<Job>): Job => ({
  id: 'job-1',
  file: '',
  subjectId: 'ma',
  subject: 'Mathe',
  title: 'job-1',
  status: 'running',
  created: new Date().toISOString(),
  ...over,
});

const material = (files: string[], of: Job = job({ kind: 'material' })) =>
  ({ context: {}, files, order: materialOrder(of, {} as never) }) as unknown as MaterialPrompt;
const exercises = () => ({ age: 11, topic: 'Brüche', order: exercisesOrder(11, 'Brüche') }) as never;

test('an avatar is drawn as a short call without tools, with low effort and its own time limit', async () => {
  const { work, asked } = claudeWork(async () => ({ ok: true, text: '<svg viewBox="0 0 10 10"></svg>' }));
  const answer = await work.drawAvatar(avatarOrder('a fox'), '/data');
  assert.equal(answer.ok, true);
  assert.equal(asked[0].kind, 'avatar');
  assert.deepEqual(asked[0].tools, []);
  assert.equal(asked[0].effort, 'low');
  assert.equal(asked[0].timeLimitMs, AVATAR_TIME_LIMIT_SECONDS * 1000);
});

test('a picture that is not a usable SVG gives badAnswer, and the log keeps no picture text', async () => {
  const { work, logger } = claudeWork(async () => ({ ok: true, text: 'Here is your fox!' }));
  assert.deepEqual(await work.drawAvatar(avatarOrder('a fox'), '/data'), { ok: false, reason: 'badAnswer' });
  assert.ok(!JSON.stringify(logger.entries).includes('fox'));
});

test('a failed avatar call passes its reason on', async () => {
  const { work } = claudeWork(async () => ({ ok: false, error: 'x', reason: 'notLoggedIn' }));
  assert.deepEqual(await work.drawAvatar(avatarOrder('a fox'), '/data'), { ok: false, reason: 'notLoggedIn' });
});

test('cancelling aborts the running drawing', async () => {
  const { work } = claudeWork(
    (task) =>
      new Promise((resolve) =>
        task.signal!.addEventListener('abort', () => resolve({ ok: false, error: 'x', reason: 'cancelled' })),
      ),
  );
  const drawing = work.drawAvatar(avatarOrder('a fox'), '/data');
  work.cancelAvatar();
  assert.deepEqual(await drawing, { ok: false, reason: 'cancelled' });
});

test('material whose file is gone fails with a text for the kid, before Claude is asked', async () => {
  const { work, asked } = claudeWork(async () => ({ ok: true, text: '{}' }));
  const { listener, steps } = listening();
  await assert.rejects(
    work.readMaterial('kim-gone', job({ kind: 'material' }), material(['gone.jpg']), listener),
    (e) => e instanceof KidError && /nochmals hoch/.test(e.message),
  );
  assert.equal(asked.length, 0);
  assert.deepEqual(steps, []);
});

test('material saves the files step before Claude starts reading', async () => {
  const kid = 'kim-files';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'material', 'page.jpg'), 'x');
  const { listener, steps } = listening();
  const { work } = claudeWork(async () => {
    steps.push('asked');
    return { ok: true, text: '{"kind":"words"}' };
  });
  const answer = await work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listener);
  assert.deepEqual(steps, ['files', 'asked']);
  assert.deepEqual(answer, { answer: { kind: 'words' }, pages: 1 });
});

test('an unreadable answer fails with a text for the kid', async () => {
  const { work } = claudeWork(async () => ({ ok: true, text: 'no json here' }));
  const { listener } = listening();
  await assert.rejects(
    work.makeExercises('kim-x', exercises(), listener),
    (e) => e instanceof KidError && e.message === UNREADABLE_RESULT,
  );
});

test('a failed Claude call fails with its own text', async () => {
  const { work } = claudeWork(async () => ({ ok: false, error: 'Claude hat zu lange gebraucht.', reason: 'timeout' }));
  const { listener } = listening();
  await assert.rejects(
    work.makeExercises('kim-x', exercises(), listener),
    (e) => e instanceof KidError && e.message === 'Claude hat zu lange gebraucht.',
  );
});

test('exercises name the topic in the instructions and pass on what Claude does', async () => {
  const { listener, steps } = listening();
  const { work, asked } = claudeWork(async (task) => {
    task.onActivity?.({ type: 'answer' });
    return { ok: true, text: '{"tasks":[]}' };
  });
  assert.deepEqual(await work.makeExercises('kim-x', exercises(), listener), { tasks: [] });
  assert.match(asked[0].instructions, /«Brüche»/);
  assert.ok(!asked[0].prompt.includes('"age"'));
  assert.deepEqual(steps, ['answer']);
});

test('material and exercises name the maths rule and leave time for its checks', async () => {
  const kid = 'kim-maths';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'material', 'page.jpg'), 'x');
  const { work, asked } = claudeWork(async () => ({ ok: true, text: '{}' }));
  const { listener } = listening();
  await work.readMaterial(
    kid,
    job({ kind: 'material', text: 'Seite 12' }),
    material([], job({ kind: 'material', text: 'Seite 12' })),
    listener,
  );
  await work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listener);
  await work.makeExercises(kid, exercises(), listener);
  for (const task of asked) {
    assert.match(task.instructions, /ibis:solve-math-rigorously.*check/);
    assert.equal(task.timeLimitMs, 300_000);
  }
});

test('every job call hands the job signal to Claude, so a cancel stops it, and keeps the default effort; a returned sheet gets 300 seconds', async () => {
  const kid = 'kim-signal';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'worksheets', 'ws-1-scan.jpg'), 'x');
  const { work, asked } = claudeWork(async () => ({ ok: true, text: '{}' }));
  const cancel = new AbortController();
  const listener: JobListener = { signal: cancel.signal, record: async () => {} };
  const sheet: SheetToRead = {
    checked: false,
    order: worksheetCheckOrder,
    sheetId: 'ws-1',
    code: 'A',
    title: 'Blatt',
    scans: ['ws-1-scan.jpg'],
    tasks: [],
  };
  await work.readMaterial(
    kid,
    job({ kind: 'material', text: 'Seite 12' }),
    material([], job({ kind: 'material', text: 'Seite 12' })),
    listener,
  );
  await work.makeExercises(kid, exercises(), listener);
  await work.readWorksheet(kid, sheet, listener);
  assert.deepEqual(
    asked.map((task) => [task.kind, task.signal === cancel.signal]),
    [
      ['material', true],
      ['exercises', true],
      ['worksheetCheck', true],
    ],
  );
  assert.ok(asked.every((task) => task.effort === undefined));
  assert.equal(asked[2].timeLimitMs, 300_000);
});

test('a diagnosis asks with the wrong tasks only, needs no file and gets 180 seconds', async () => {
  const { work, asked } = claudeWork(async () => ({ ok: true, text: '{"items":[]}' }));
  const { listener } = listening();
  const tasks = [{ n: 2, question: '42 − 17', solution: '25', read: '35' }];
  assert.deepEqual(await work.diagnoseSheet('kim-x', { order: diagnosisOrder, sheetId: 'ws-1', tasks }, listener), {
    items: [],
  });
  const [call] = asked;
  assert.deepEqual([call.kind, call.tools, call.timeLimitMs], ['sheetDiagnosis', ['Skill'], 180_000]);
  assert.deepEqual(JSON.parse(call.prompt), { tasks });
  assert.match(call.instructions, /ibis:worksheet-check.*ibis:solve-math-rigorously/);
});

function withJobTools(answer: (task: ClaudeTask) => Promise<ClaudeReply>) {
  const opened: string[] = [];
  const asked: ClaudeTask[] = [];
  const tools = {
    openJob: async (kidId: string, jobId: string) => {
      opened.push(`open ${kidId} ${jobId}`);
      return {
        mcpConfig: { mcpServers: {} },
        tools: ['mcp__ibis__find_representations'],
        close: () => opened.push('close'),
      };
    },
  };
  const work = new ClaudeWork({
    claude: { ask: (task) => (asked.push(task), answer(task)) },
    logger: new MemoryLogger(),
    tools,
  });
  return { work, opened, asked };
}

test('a material job reaches the library tools only during its Claude call, also when the call fails', async () => {
  const kid = 'kim-tools';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'material', 'page.jpg'), 'x');
  const ok = withJobTools(async () => ({ ok: true, text: '{"kind":"words"}' }));
  await ok.work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listening().listener);
  assert.deepEqual(ok.opened, [`open ${kid} job-1`, 'close']);
  assert.deepEqual(ok.asked[0].mcp?.tools, ['mcp__ibis__find_representations']);
  assert.match(ok.asked[0].instructions, /find_representations/);

  const failed = withJobTools(async () => ({ ok: false, error: 'Claude hat zu lange gebraucht.', reason: 'timeout' }));
  await assert.rejects(
    failed.work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listening().listener),
  );
  assert.deepEqual(failed.opened, [`open ${kid} job-1`, 'close']);
});

test('a revision sends the template, the crop and the photo, with the library tools', async () => {
  const { work, opened, asked } = withJobTools(async () => ({ ok: true, text: '{"template":{}}' }));
  const answer = await work.reviseRepresentation(
    'kim-rev',
    job({ kind: 'representation' }),
    {
      order: revisionOrder,
      question: 'Wo ist 40?',
      name: 'Zahlenstrahl',
      values: { to: 40 },
      original: 'job-0-0.png',
      photo: '1~heft.jpg',
      material: [],
    },
    listening().listener,
  );
  assert.deepEqual(answer, { template: {} });
  assert.equal(asked[0].kind, 'representation');
  assert.match(asked[0].prompt, /originals\/job-0-0\.png/);
  assert.match(asked[0].prompt, /1~heft\.jpg/);
  assert.deepEqual(opened, ['open kim-rev job-1', 'close']);
});

test('the source search runs with only web tools and skills, in an empty folder of its own, and knows no kid', async () => {
  const seen: { folder: string; files: string[] }[] = [];
  const { work, asked } = claudeWork(async (task) => {
    const fs = await import('node:fs/promises');
    seen.push({ folder: task.folder, files: await fs.readdir(task.folder) });
    return { ok: true, text: '{"finds":[]}' };
  });
  const prompt = { subject: 'Mathe', topic: 'Brüche', grade: '5', gap: 'Brüche kürzen', avoid: [] };
  assert.deepEqual(await work.searchSources({ ...prompt, order: sourceSearchOrder }, listening().listener), {
    finds: [],
  });
  const [call] = asked;
  assert.equal(call.kind, 'sourceSearch');
  assert.deepEqual(call.tools, ['WebSearch', 'WebFetch', 'Skill']);
  assert.deepEqual(JSON.parse(call.prompt), prompt);
  assert.deepEqual(seen[0].files, []);
  assert.ok(!call.folder.startsWith(storage.HOME), 'not in the data folder');
  assert.ok(path.basename(call.folder).startsWith('ibis-tutor-search-'));
  const fs = await import('node:fs/promises');
  await assert.rejects(fs.access(call.folder), 'the folder is gone afterwards');
});

test('a failed source search is a message for the parents, and its folder is gone too', async () => {
  const { work, asked } = claudeWork(async () => ({ ok: false, reason: 'failed', error: 'Claude hat aufgehört.' }));
  const prompt = { subject: 'Mathe', gap: 'Brüche', avoid: [], order: sourceSearchOrder };
  await assert.rejects(work.searchSources(prompt, listening().listener), (e) => e instanceof KidError);
  const fs = await import('node:fs/promises');
  await assert.rejects(fs.access(asked[0].folder));
});
