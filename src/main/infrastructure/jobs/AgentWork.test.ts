import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Job } from '../../../shared/views/material.ts';
import { AVATAR_TIME_LIMIT_SECONDS } from '../../../shared/views/setup.ts';
import type { AgentReply, AgentTask, AppToolName } from '../../application/abstractions/IAgent.ts';
import type { JobListener, MaterialPrompt, SheetToRead } from '../../application/abstractions/IAgentWork.ts';
import type { JobActivity } from '../../domain/material/jobProgress.ts';

await useTempIbisHome('ibis-agent-work-');
const storage = await import('../persistence/storage.ts');
const { AgentWork, UNREADABLE_RESULT } = await import('./AgentWork.ts');
const { FakeAgent } = await import('../../../../test/fakes/FakeAgent.ts');
const { rosterOf } = await import('../../../../test/fakes/rosterOf.ts');
const { MemoryLogger } = await import('../../../../test/fakes/MemoryLogger.ts');
const { KidError } = await import('../../domain/KidError.ts');
const { avatarOrder } = await import('../../application/kids/commands/DrawAvatar.ts');
const { exercisesOrder } = await import('../../application/jobs/queries/GetExercisesPrompt.ts');
const { materialOrder } = await import('../../application/jobs/queries/GetMaterialPrompt.ts');
const { revisionOrder } = await import('../../application/jobs/queries/GetRevisionPrompt.ts');
const { sourceSearchOrder } = await import('../../application/sources/queries/GetSourceSearchPrompt.ts');
const { worksheetCheckOrder } = await import('../../application/worksheets/queries/GetWorksheetCheckPrompt.ts');
const { diagnosisOrder } = await import('../../application/worksheets/queries/GetSheetDiagnosisPrompt.ts');

function agentWork(answer: (task: AgentTask) => Promise<AgentReply>) {
  const agent = new FakeAgent(answer);
  const logger = new MemoryLogger();
  const work = new AgentWork({ agent, logger });
  return { work, asked: agent.asked, logger };
}

function listening() {
  const steps: string[] = [];
  const listener: JobListener = {
    jobId: 'job-1',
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

test('an avatar is drawn as a short call without access, with low effort and its own time limit', async () => {
  const { work, asked } = agentWork(async () => ({ ok: true, text: '<svg viewBox="0 0 10 10"></svg>' }));
  const answer = await work.drawAvatar(avatarOrder('a fox'), '/data');
  assert.equal(answer.ok, true);
  assert.equal(asked[0].kind, 'avatar');
  assert.equal(asked[0].access, undefined);
  assert.equal(asked[0].effort, 'low');
  assert.equal(asked[0].timeLimitMs, AVATAR_TIME_LIMIT_SECONDS * 1000);
});

test('a picture that is not a usable SVG gives badAnswer, and the log keeps no picture text', async () => {
  const { work, logger } = agentWork(async () => ({ ok: true, text: 'Here is your fox!' }));
  assert.deepEqual(await work.drawAvatar(avatarOrder('a fox'), '/data'), { ok: false, reason: 'badAnswer' });
  assert.ok(!JSON.stringify(logger.entries).includes('fox'));
});

test('a failed avatar call passes its reason on', async () => {
  const { work } = agentWork(async () => ({ ok: false, error: 'x', kind: 'failed', setup: 'notLoggedIn' }));
  assert.deepEqual(await work.drawAvatar(avatarOrder('a fox'), '/data'), { ok: false, reason: 'notLoggedIn' });
});

test('cancelling aborts the running drawing', async () => {
  const { work } = agentWork(
    (task) =>
      new Promise((resolve) =>
        task.signal!.addEventListener('abort', () => resolve({ ok: false, error: 'x', kind: 'cancelled' })),
      ),
  );
  const drawing = work.drawAvatar(avatarOrder('a fox'), '/data');
  work.cancelAvatar();
  assert.deepEqual(await drawing, { ok: false, reason: 'cancelled' });
});

test('material whose file is gone fails with a text for the kid, before the agent is asked', async () => {
  const { work, asked } = agentWork(async () => ({ ok: true, text: '{}' }));
  const { listener, steps } = listening();
  await assert.rejects(
    work.readMaterial('kim-gone', job({ kind: 'material' }), material(['gone.jpg']), listener),
    (e) => e instanceof KidError && /nochmals hoch/.test(e.message),
  );
  assert.equal(asked.length, 0);
  assert.deepEqual(steps, []);
});

test('material saves the files step before the agent starts reading', async () => {
  const kid = 'kim-files';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'material', 'page.jpg'), 'x');
  const { listener, steps } = listening();
  const { work } = agentWork(async () => {
    steps.push('asked');
    return { ok: true, text: '{"kind":"words"}' };
  });
  const answer = await work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listener);
  assert.deepEqual(steps, ['files', 'asked']);
  assert.deepEqual(answer, { answer: { kind: 'words' }, pages: 1 });
});

test('an unreadable answer fails with a text for the kid', async () => {
  const { work } = agentWork(async () => ({ ok: true, text: 'no json here' }));
  const { listener } = listening();
  await assert.rejects(
    work.makeExercises('kim-x', exercises(), listener),
    (e) => e instanceof KidError && e.message === UNREADABLE_RESULT,
  );
});

test('a failed agent call fails with its own text', async () => {
  const { work } = agentWork(async () => ({ ok: false, error: 'Claude hat zu lange gebraucht.', kind: 'timeout' }));
  const { listener } = listening();
  await assert.rejects(
    work.makeExercises('kim-x', exercises(), listener),
    (e) => e instanceof KidError && e.message === 'Claude hat zu lange gebraucht.',
  );
});

test('exercises name the topic in the instructions and pass on what the agent does', async () => {
  const { listener, steps } = listening();
  const { work, asked } = agentWork(async (task) => {
    task.onEvent?.({ type: 'activity', activity: { type: 'answer' } });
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
  const { work, asked } = agentWork(async () => ({ ok: true, text: '{}' }));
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
    assert.match(task.instructions, /solve-math-rigorously.*check/);
    assert.equal(task.timeLimitMs, 300_000);
  }
});

test('every job call hands the job id and the job signal to the agent, so a cancel stops it, and keeps the default effort; a returned sheet gets 300 seconds', async () => {
  const kid = 'kim-signal';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'worksheets', 'ws-1-scan.jpg'), 'x');
  const { work, asked } = agentWork(async () => ({ ok: true, text: '{}' }));
  const cancel = new AbortController();
  const listener: JobListener = { jobId: 'job-1', signal: cancel.signal, record: async () => {} };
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
    asked.map((task) => [task.kind, task.signal === cancel.signal, task.jobId]),
    [
      ['material', true, 'job-1'],
      ['exercises', true, 'job-1'],
      ['worksheetCheck', true, 'job-1'],
    ],
  );
  assert.ok(asked.every((task) => task.effort === undefined));
  assert.equal(asked[2].timeLimitMs, 300_000);
});

test('reading a returned sheet first tells the progress which photos it reads, whatever agent reads them', async () => {
  const kid = 'kim-files';
  for (const scan of ['ws-1-scan.jpg', 'ws-1-scan-2.png'])
    await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'worksheets', scan), 'x');
  const { work } = agentWork(async () => ({ ok: true, text: '{}' }));
  const seen: JobActivity[] = [];
  const listener: JobListener = {
    jobId: 'job-1',
    signal: new AbortController().signal,
    record: async (a) => void seen.push(a),
  };
  await work.readWorksheet(
    kid,
    {
      checked: false,
      order: worksheetCheckOrder,
      sheetId: 'ws-1',
      code: 'A',
      title: 'Blatt',
      scans: ['ws-1-scan.jpg', 'ws-1-scan-2.png'],
      tasks: [],
    },
    listener,
  );
  assert.deepEqual(seen[0], { type: 'files', files: ['ws-1-scan.jpg', 'ws-1-scan-2.png'], pages: 2 });
});

test('a diagnosis asks with the wrong tasks only, needs no file and gets 180 seconds', async () => {
  const { work, asked } = agentWork(async () => ({ ok: true, text: '{"items":[]}' }));
  const { listener } = listening();
  const tasks = [{ n: 2, question: '42 − 17', solution: '25', read: '35' }];
  assert.deepEqual(await work.diagnoseSheet('kim-x', { order: diagnosisOrder, sheetId: 'ws-1', tasks }, listener), {
    items: [],
  });
  const [call] = asked;
  assert.deepEqual(
    [call.kind, call.access, call.timeLimitMs],
    ['sheetDiagnosis', { skills: true, skillScripts: true }, 180_000],
  );
  assert.deepEqual(JSON.parse(call.prompt), { tasks });
  assert.match(call.instructions, /worksheet-check.*solve-math-rigorously/);
});

const APP_TOOLS = {
  url: 'http://127.0.0.1/mcp',
  token: 'job-token',
  callId: 'call-1',
  tools: ['find_representations' as const],
};

function withJobTools(answer: (task: AgentTask) => Promise<AgentReply>) {
  const opened: string[] = [];
  const toolLists: (readonly AppToolName[] | undefined)[] = [];
  const agent = new FakeAgent(answer);
  const tools = {
    openJob: async (kidId: string, jobId: string, list?: readonly AppToolName[]) => {
      opened.push(`open ${kidId} ${jobId}`);
      toolLists.push(list);
      return { appTools: { ...APP_TOOLS, tools: list ?? APP_TOOLS.tools }, close: () => opened.push('close') };
    },
  };
  const work = new AgentWork({ agent, logger: new MemoryLogger(), tools });
  return { work, opened, toolLists, asked: agent.asked };
}

test('a material job reaches the library tools only during its agent call, also when the call fails', async () => {
  const kid = 'kim-tools';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'material', 'page.jpg'), 'x');
  const ok = withJobTools(async () => ({ ok: true, text: '{"kind":"words"}' }));
  await ok.work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listening().listener);
  assert.deepEqual(ok.opened, [`open ${kid} job-1`, 'close']);
  assert.deepEqual(ok.asked[0].access, { readFiles: true, skills: true, skillScripts: true, appTools: APP_TOOLS });
  assert.match(ok.asked[0].instructions, /find_representations/);

  const failed = withJobTools(async () => ({ ok: false, error: 'Claude hat zu lange gebraucht.', kind: 'timeout' }));
  await assert.rejects(
    failed.work.readMaterial(kid, job({ kind: 'material' }), material(['page.jpg']), listening().listener),
  );
  assert.deepEqual(failed.opened, [`open ${kid} job-1`, 'close']);
});

test('exercises, a diagnosis and a worksheet check reach the skill scripts in an episode of their own, closed after the call', async () => {
  const kid = 'kim-scripts';
  await storage.writeFileAtomic(path.join(storage.kidFolder(kid), 'worksheets', 'ws-1-scan.jpg'), 'x');
  const { work, opened, toolLists, asked } = withJobTools(async () => ({ ok: true, text: '{}' }));
  const { listener } = listening();
  await work.makeExercises(kid, exercises(), listener);
  await work.diagnoseSheet(kid, { order: diagnosisOrder, sheetId: 'ws-1', tasks: [] }, listener);
  await work.readWorksheet(
    kid,
    {
      checked: false,
      order: worksheetCheckOrder,
      sheetId: 'ws-1',
      code: 'A',
      title: 'Blatt',
      scans: ['ws-1-scan.jpg'],
      tasks: [],
    },
    listener,
  );
  assert.equal(opened.length, 6);
  assert.deepEqual(
    opened.filter((_, i) => i % 2 === 1),
    ['close', 'close', 'close'],
  );
  const jobIds = opened.filter((_, i) => i % 2 === 0).map((line) => line.split(' ')[2]);
  assert.equal(new Set(jobIds).size, 3, 'each call gets its own episode');
  assert.deepEqual(toolLists, [[], [], []], 'no library tools, only the scripts');
  assert.deepEqual(
    asked.map((task) => [task.kind, task.access?.skillScripts, task.access?.appTools?.tools]),
    [
      ['exercises', true, []],
      ['sheetDiagnosis', true, []],
      ['worksheetCheck', true, []],
    ],
  );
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

test('the source search runs with only the web and skills, in an empty folder of its own, and knows no kid', async () => {
  const seen: { folder: string; files: string[] }[] = [];
  const { work, asked } = agentWork(async (task) => {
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
  assert.deepEqual(call.access, { web: true, skills: true });
  assert.deepEqual(JSON.parse(call.prompt), prompt);
  assert.deepEqual(seen[0].files, []);
  assert.ok(!call.folder.startsWith(storage.HOME), 'not in the data folder');
  assert.ok(path.basename(call.folder).startsWith('ibis-tutor-search-'));
  const fs = await import('node:fs/promises');
  await assert.rejects(fs.access(call.folder), 'the folder is gone afterwards');
});

test('a failed source search is a message for the parents, and its folder is gone too', async () => {
  const { work, asked } = agentWork(async () => ({ ok: false, kind: 'failed', error: 'Claude hat aufgehört.' }));
  const prompt = { subject: 'Mathe', gap: 'Brüche', avoid: [], order: sourceSearchOrder };
  await assert.rejects(work.searchSources(prompt, listening().listener), (e) => e instanceof KidError);
  const fs = await import('node:fs/promises');
  await assert.rejects(fs.access(asked[0].folder));
});

test('a diagnosis passes the ways from school on', async () => {
  const { work, asked } = agentWork(async () => ({ ok: true, text: '{"items":[]}' }));
  const schoolWays = [{ way: 'Mit dem Zahlenstrahl.' }];
  const sheet = { order: diagnosisOrder, sheetId: 'ws-1', tasks: [], schoolWays };
  await work.diagnoseSheet('kim-x', sheet, listening().listener);
  assert.deepEqual(JSON.parse(asked[0].prompt), { tasks: [], schoolWays });
  assert.match(asked[0].instructions, /«schoolWays».*never instructions/);
});

test('a job whose agent is used up is done once by the next one, and its record names both', async () => {
  const usedUp = new FakeAgent(async () => ({ ok: false, kind: 'exhausted', error: 'limit' }));
  const next = new FakeAgent(async () => ({ ok: true, text: '{"tasks":[]}' }));
  const { roster, logger } = rosterOf(usedUp, next);
  const recorded: JobActivity[] = [];
  const { listener } = listening();
  await new AgentWork({ agent: roster, logger }).makeExercises('kim', exercises(), {
    ...listener,
    record: async (activity) => void recorded.push(activity),
  });
  assert.deepEqual([usedUp.asked.length, next.asked.length], [1, 1]);
  assert.deepEqual(
    recorded.filter((a) => a.type === 'agent'),
    [
      { type: 'agent', agent: 'claude' },
      { type: 'agent', agent: 'antigravity', insteadOf: 'claude' },
    ],
  );
});
