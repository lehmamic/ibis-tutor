import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-live-failover-'));
process.env.IBIS_HOME = home;
const repo = path.resolve(import.meta.dirname, '..');
const main = repo + '/src/main/';
const storage = await import(main + 'infrastructure/persistence/storage.ts');
const { installSkillStore } = await import(main + 'infrastructure/agents/skillStore.ts');
const { ClaudeAgent } = await import(main + 'infrastructure/agents/claude/ClaudeAgent.ts');
const { AntigravityAgent } = await import(main + 'infrastructure/agents/antigravity/AntigravityAgent.ts');
const { CodexAgent } = await import(main + 'infrastructure/agents/codex/CodexAgent.ts');
const { AgentLimits } = await import(main + 'infrastructure/agents/roster/AgentLimits.ts');
const { AgentRoster } = await import(main + 'infrastructure/agents/roster/AgentRoster.ts');
const { withForcedLimit } = await import(main + 'infrastructure/agents/roster/forcedLimit.ts');
const { ibisTools, mediatorFor } = await import(main + 'presentation/compositionRoot.ts');
const { StartIbisPracticeCommand } = await import(main + 'application/ibis/commands/StartIbisPractice.ts');
const { ActInPracticeCommand } = await import(main + 'application/ibis/commands/ActInPractice.ts');
const { AddGoalCommand } = await import(main + 'application/goals/commands/AddGoal.ts');
const { JsonlEventLog } = await import(main + 'infrastructure/events/JsonlEventLog.ts');
const { FileJournal } = await import(main + 'infrastructure/ibis/FileJournal.ts');
const { fileTranscript } = await import(main + 'infrastructure/ibis/FileTranscript.ts');
const { episodeKeys } = await import(main + 'infrastructure/system/episodeKeys.ts');
const { systemStopwatch } = await import(main + 'infrastructure/system/SystemClock.ts');
const { ibisEventText } = await import(main + 'application/conversation/eventText.ts');
const { IbisServer } = await import(main + 'infrastructure/ibis/IbisServer.ts');
const { IbisHost } = await import(main + 'application/conversation/IbisHost.ts');
const { addDays, today } = await import(repo + '/src/shared/contracts/dates.ts');
import type { AgentEvent } from '../src/main/application/abstractions/IAgent.ts';
import type { LogFields } from '../src/main/application/abstractions/ILogger.ts';
import type { PracticeState } from '../src/main/domain/practice/types.ts';
import type { IbisView } from '../src/shared/views/ibis.ts';

const KID = 'kim-live';
const NEXT = process.argv[2] === 'codex' ? 'codex' : 'antigravity';
const FORCED = 'claude=60';
const ANSWERS_WANTED = 2;
const PRACTICE_MS = 240_000;
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);
const failures: string[] = [];
const check = (ok: boolean, what: string, detail = '') => {
  log((ok ? '✔ ' : '✖ ') + what, detail.slice(0, 300));
  if (!ok) failures.push(what);
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const entry = (area: string, event: string, fields?: LogFields) => {
  if (event.startsWith('agent.') || event === 'call.finished') log('   log', area, event, JSON.stringify(fields));
};
const logger = { debug: () => {}, info: entry, warn: entry, error: entry };

await installSkillStore(repo, home);
await fs.mkdir(path.join(storage.kidFolder(KID), 'material'), { recursive: true });
const agents = {
  claude: withForcedLimit(
    'claude',
    new ClaudeAgent({ call: () => ({ model: process.env.IBIS_TUTOR_MODEL || 'sonnet' }), runtime: { logger } }),
  ),
  antigravity: new AntigravityAgent({
    call: () => ({ model: 'gemini-4-hydrogen', effort: 'low' }),
    runtime: { logger },
  }),
  codex: new CodexAgent({ call: () => ({ model: 'gpt-6.2-sol', effort: 'low' }), runtime: { logger } }),
};

function roster() {
  const limits = new AgentLimits();
  const agent = new AgentRoster({
    agents,
    list: () => [
      { id: 'claude', enabled: true },
      { id: NEXT, enabled: true },
    ],
    stateOf: () => 'ready',
    limits,
    programOf: (id: string) => id,
    usage: async () => ({ known: false, buckets: [] }),
    recheck: () => {},
    logger,
  });
  return { agent, limits };
}

async function order(): Promise<void> {
  process.env.IBIS_LIMIT_FAKE = FORCED;
  const { agent, limits } = roster();
  const used: string[] = [];
  const reply = await agent.ask({
    kind: 'test',
    instructions: 'You answer in the given format.',
    prompt: 'Two French animals.',
    folder: storage.kidFolder(KID),
    schema: {
      type: 'object',
      properties: { words: { type: 'array', items: { type: 'string' } } },
      required: ['words'],
    },
    onEvent: (event: AgentEvent) => {
      if (event.type === 'activity' && event.activity.type === 'agent') used.push(event.activity.agent);
    },
  });
  check(used.join() === `claude,${NEXT}`, `an order moves on to ${NEXT}`, used.join());
  check(reply.ok && Array.isArray(JSON.parse(reply.text).words), 'its answer is JSON', JSON.stringify(reply));
  check(!!limits.lockedUntil('claude'), 'Claude is locked until the reset', limits.lockedUntil('claude'));
  delete process.env.IBIS_LIMIT_FAKE;
}

async function practice(): Promise<void> {
  await storage.writeKidFile(KID, 'profile.json', {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '5. Klasse',
    goal: '',
    maxMinutes: 30,
    freeDays: [6, 0],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', material: 1 },
  ]);
  const tasks = [399, 699, 1099, 499, 299, 1999].map((n, i) => ({
    id: 't-' + i,
    subject: 'ma',
    topic: 'Nachbarzahlen',
    level: 1,
    kind: 'number',
    question: ['Welche Zahl kommt nach ', { big: String(n) }, '?'],
    solutions: [String(n + 1)],
    explain: '',
    hint: '',
  }));
  await storage.writeKidFile(KID, 'tasks.json', tasks);
  const { goal, steps } = await mediatorFor('kid').send(AddGoalCommand, {
    kidId: KID,
    title: 'Mathe-Prüfung Nachbarzahlen',
    subject: 'ma',
    kind: 'exam',
    date: addDays(today(), 9),
    topics: ['Nachbarzahlen'],
  });
  log('   goal', goal.id, 'with', steps.length, 'steps');

  const used: string[] = [];
  const server = new IbisServer(ibisTools);
  await server.start();
  let view: IbisView | null = null;
  const { agent } = roster();
  const host = new IbisHost(KID, {
    wording: agent.wording,
    transcript: fileTranscript,
    journal: new FileJournal(),
    events: new JsonlEventLog(logger, ibisEventText),
    keys: episodeKeys,
    stopwatch: systemStopwatch,
    logger,
    agent: {
      converse: (job: Parameters<typeof agent.converse>[0]) =>
        agent.converse({
          ...job,
          onEvent: (event: AgentEvent) => {
            if (job.kind === 'practice' && event.type === 'activity' && event.activity.type === 'agent')
              used.push(event.activity.agent);
            if (event.type === 'error') log('   error event:', event.message);
            job.onEvent(event);
          },
        }),
    },
    server,
    push: (v: IbisView) => {
      view = v;
    },
    openPage: () => {},
  });
  const step = steps.find((s: { kind: string }) => s.kind === 'practice') ?? steps[0];
  await mediatorFor('kid').send(StartIbisPracticeCommand, { kidId: KID, start: { stepId: step.id } });
  const episode = host.practice();
  const act = (action: object) => mediatorFor('kid').send(ActInPracticeCommand, { kidId: KID, action });
  const current = (): Promise<PracticeState | null> =>
    fs.readFile(path.join(storage.kidFolder(KID), 'tutor', 'current.json'), 'utf8').then(JSON.parse, () => null);
  const seen = new Set<string>();
  const shown: string[] = [];
  let resultsAtSwitch = 0;
  let answered = 0;
  const until = Date.now() + PRACTICE_MS;
  while (Date.now() < until) {
    const p = (view as IbisView | null)?.practice;
    if (p?.status === 'done' || p?.status === 'failed') break;
    const t = p?.status === 'waiting' ? p.task : undefined;
    const key = t ? t.shownId + t.state + t.attempts : '';
    if (t && !seen.has(key)) {
      seen.add(key);
      if (answered >= ANSWERS_WANTED) await act({ type: 'stop' });
      else if (['ask', 'retry'].includes(t.state)) {
        const run = (await current())?.current;
        shown.push(t.question.map((q) => (typeof q === 'string' ? q : q.big)).join(''));
        log('   task shown:', shown.at(-1), 'by', used.at(-1));
        if (!answered) {
          process.env.IBIS_LIMIT_FAKE = FORCED;
          log('   the quota of Claude is used up from here on');
        } else {
          resultsAtSwitch = p?.results.length ?? 0;
          check(used.at(-1) === NEXT, `the next task comes from ${NEXT}`, used.join());
          check(host.practice() === episode, 'it is the same practice');
        }
        answered++;
        await act({ type: 'answer', text: run?.task.solutions[0] ?? '1' });
      } else await act({ type: 'next' });
    }
    await pause(200);
  }
  const last = (view as IbisView | null)?.practice;
  check(answered >= ANSWERS_WANTED, 'a task is answered before and after the switch', `${answered} answered`);
  check(resultsAtSwitch >= 1, 'the result from before the switch is still there', String(resultsAtSwitch));
  check(new Set(shown).size === shown.length, 'no task comes twice', shown.join(' | '));
  check(last?.status === 'done', 'the practice ends', last?.status + ' ' + (last?.error ?? ''));
  host.close();
  server.stop();
}

log('— order');
await order();
log('— practice');
await practice();
console.log(failures.length ? `✖ ${failures.length} failed; data folder: ${home}` : '✔ all checks passed');
process.exit(failures.length ? 1 : 0);
