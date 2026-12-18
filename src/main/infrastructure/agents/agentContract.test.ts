import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { fakeAgy, openConfine } from '../../../../test/fakes/fakeAgy.ts';
import {
  codexFailed,
  codexLimits,
  type CodexScript,
  codexTurn,
  fakeCodex,
  openCodex,
} from '../../../../test/fakes/fakeCodex.ts';
import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { AgentEvent, AgentReply, IAgent } from '../../application/abstractions/IAgent.ts';
import type { SkillName } from '../../application/abstractions/IAgentWording.ts';
import { agentWording } from './shared/agentWording.ts';

await useTempIbisHome('ibis-agent-contract-');
const { kidFolder } = await import('../persistence/storage.ts');
const { ClaudeAgent } = await import('./claude/ClaudeAgent.ts');
const { askClaude } = await import('./claude/claudeAsk.ts');
const { startConversation } = await import('./claude/claudeConversation.ts');
const { AntigravityAgent } = await import('./antigravity/AntigravityAgent.ts');
const { CodexAgent } = await import('./codex/CodexAgent.ts');

const KID = 'kim';
const PROMPT = 'a secret wish about a purple fox';
const TOKEN = 'episode-token-4711';
const SCHEMA = { type: 'object', properties: { words: { type: 'array', items: { type: 'string' } } } };
const unixOnly = { skip: process.platform === 'win32' };
const folder = kidFolder(KID);
fs.mkdirSync(folder, { recursive: true });

type Mode = 'json' | 'turns' | 'failedTurn' | 'usedUp' | 'usedUpTurn' | 'slow' | 'error' | 'login' | 'missing';

const claudeText = (text: string) =>
  JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
const claudeResult = (result: string, failed = false) =>
  JSON.stringify({ type: 'result', is_error: failed, result, usage: { input_tokens: 3, output_tokens: 5 } });
const RESET_S = 1_893_488_400;
const claudeRefusal = (more: object = {}) =>
  JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: RESET_S, ...more } });
const say = (...lines: string[]) => lines.map((line) => `printf '%s\\n' '${line}'`).join('\n');

const CLAUDE_SCRIPTS: Record<Exclude<Mode, 'missing'>, string> = {
  json: say(claudeText('{"words":["chat","chien"]}'), claudeResult('{"words":["chat","chien"]}')),
  turns: `read -r a\n${say(claudeText('Got it, 815.'), claudeResult('Got it, 815.'))}\nread -r b\n${say(claudeText('815.'), claudeResult('815.'))}\ncat > /dev/null`,
  failedTurn: `read -r a\n${say(claudeResult('Overloaded', true))}\nread -r b\n${say(claudeText('815.'), claudeResult('815.'))}\ncat > /dev/null`,
  usedUp: `${say(claudeRefusal(), claudeResult('You have hit your limit', true))}\nexit 1`,
  usedUpTurn: `read -r a\n${say(claudeRefusal(), claudeResult('You have hit your limit', true))}\ncat > /dev/null`,
  slow: 'exec sleep 20',
  error: `${say(claudeResult('Overloaded', true))}\nexit 1`,
  login: `${say(claudeResult('Not logged in', true))}\nexit 1`,
};

function claudeScript(script: string | null): string {
  const command = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'contract-claude-')), 'claude');
  if (script !== null) fs.writeFileSync(command, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return command;
}

function claude(mode: Mode, logger: MemoryLogger): IAgent {
  const command = claudeScript(mode === 'missing' ? null : CLAUDE_SCRIPTS[mode]);
  return new ClaudeAgent({
    call: () => ({ model: 'sonnet' }),
    ask: (options) => askClaude({ ...options, command, logger }),
    converse: (options) => startConversation({ ...options, command, logger }),
  });
}

const agyResult = (status: string, error: string) =>
  JSON.stringify({ event: 'result', result: { status, response: '', error, finished_reason: 'error' } });

const AGY_SCRIPTS: Record<Exclude<Mode, 'missing'>, (fixture: (name: string) => string) => string> = {
  json: (fixture) => fixture('json'),
  turns: (fixture) => `read -r a\n${fixture('turn1')}\nread -r b\n${fixture('turn2')}\ncat > /dev/null`,
  failedTurn: (fixture) =>
    `read -r a\n${say(agyResult('ERROR', 'Overloaded'))}\nread -r b\n${fixture('turn2')}\ncat > /dev/null`,
  usedUp: () => `${say(agyResult('ERROR', 'individual quota reached'))}\nexit 1`,
  usedUpTurn: () => `read -r a\n${say(agyResult('ERROR', 'individual quota reached'))}\ncat > /dev/null`,
  slow: () => 'exec sleep 20',
  error: () => `${say(agyResult('ERROR', 'Overloaded'))}\nexit 1`,
  login: () => "echo 'error: authentication failed or timed out' >&2\nexit 1",
};

function antigravity(mode: Mode, logger: MemoryLogger): IAgent {
  const fake = fakeAgy(mode === 'missing' ? () => '' : AGY_SCRIPTS[mode]);
  return new AntigravityAgent({
    runtime: {
      program: () => (mode === 'missing' ? null : fake.program),
      confine: openConfine,
      loginHome: fake.loginHome,
      tmp: fake.tmp,
      logger,
    },
  });
}

const codexUsedUp = [codexLimits([100, RESET_S], [40, RESET_S + 60]), codexFailed('Used up', 'usageLimitExceeded')];

const CODEX_SCRIPTS: Record<Exclude<Mode, 'missing'>, CodexScript> = {
  json: { turns: [codexTurn('{"words":["chat","chien"]}')] },
  turns: { turns: [codexTurn('Got it, 815.', 'a'), codexTurn('815.', 'b')] },
  failedTurn: { turns: [[codexFailed('Overloaded', 'serverOverloaded')], codexTurn('815.')] },
  usedUp: { turns: [codexUsedUp] },
  usedUpTurn: { turns: [codexUsedUp] },
  slow: { silent: true },
  error: { turns: [[codexFailed('Overloaded', 'serverOverloaded')]] },
  login: { turns: [[codexFailed('Please sign in', 'unauthorized')]] },
};

function codex(mode: Mode, logger: MemoryLogger): IAgent {
  const fake = fakeCodex(mode === 'missing' ? {} : CODEX_SCRIPTS[mode]);
  return new CodexAgent({
    runtime: {
      program: () => (mode === 'missing' ? null : fake.program),
      confine: openCodex,
      loginHome: fake.loginHome,
      tmp: fake.tmp,
      logger,
    },
  });
}

const reasonOf = (reply: AgentReply) => (reply.ok ? 'ok' : (reply.setup ?? reply.kind));
const textsOf = (events: AgentEvent[]) => events.flatMap((e) => (e.type === 'text' ? [e.text.trim()] : []));
const endsOf = (events: AgentEvent[]) => events.filter((e) => e.type === 'done' || e.type === 'error');
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

for (const [name, agentWith] of [
  ['Claude', claude],
  ['Antigravity', antigravity],
  ['Codex', codex],
] as const) {
  const ask = async (mode: Mode, more: { jobId?: string; timeLimitMs?: number; signal?: AbortSignal } = {}) => {
    const logger = new MemoryLogger();
    const events: AgentEvent[] = [];
    const started = Date.now();
    const reply = await agentWith(mode, logger).ask({
      kind: 'test',
      instructions: 'Answer.',
      prompt: PROMPT,
      folder,
      schema: SCHEMA,
      access: {
        readFiles: true,
        skills: true,
        appTools: { url: 'http://127.0.0.1:1/mcp', token: TOKEN, callId: 'episode-1' },
      },
      onEvent: (e) => events.push(e),
      ...more,
    });
    return { reply, events, logger, tookMs: Date.now() - started };
  };

  const converse = (mode: Mode) => {
    const events: AgentEvent[] = [];
    let ended: () => void = () => {};
    const session = agentWith(mode, new MemoryLogger()).converse({
      kind: 'talk',
      kidId: KID,
      instructions: 'Talk.',
      appTools: { url: 'http://127.0.0.1:1/mcp', token: TOKEN, callId: 'episode-1' },
      recap: () => '',
      onEvent: (e) => {
        events.push(e);
        if (e.type === 'done' || e.type === 'error') ended();
      },
    });
    const nextEnd = () => new Promise<void>((resolve) => (ended = resolve));
    const turn = (text: string) => {
      const end = nextEnd();
      session.send(text);
      return end;
    };
    return { events, session, turn, nextEnd };
  };

  test(`${name}: ask with a schema answers with JSON and ends with done`, unixOnly, async () => {
    const { reply, events } = await ask('json');
    assert.deepEqual(reply.ok && JSON.parse(reply.text), { words: ['chat', 'chien'] });
    assert.deepEqual(events.at(-1), { type: 'done', ended: true });
    assert.ok(events.some((e) => e.type === 'usage' && e.outputTokens));
  });

  test(`${name}: the log holds no token, and prompt and answer only as content at debug`, unixOnly, async () => {
    const { logger } = await ask('json');
    assert.ok(!JSON.stringify(logger.entries).includes(TOKEN));
    const open = logger.entries.map(({ level, fields, ...entry }) => {
      const { content, ...rest } = fields ?? {};
      return { ...entry, level, fields: level === 'debug' ? rest : { ...rest, content } };
    });
    const log = JSON.stringify(open);
    assert.match(log, /call\.finished/);
    for (const text of [PROMPT, 'chien']) assert.ok(!log.includes(text), text);
    assert.deepEqual(
      logger.at('debug').map((e) => [e.event, e.fields!.part]),
      [
        ['call.sent', 'instructions'],
        ['call.sent', 'prompt'],
        ['call.answered', undefined],
      ],
    );
  });

  test(
    `${name}: start and end of a call carry the id of its tool calls, the job and the access`,
    unixOnly,
    async () => {
      const { logger } = await ask('json', { jobId: 'job-1' });
      const entries = logger.at('info').filter((e) => e.event.startsWith('call.'));
      assert.deepEqual(
        entries.map(({ event, fields: f }) => [event, f!.correlationId, f!.jobId, f!.readFiles, f!.scripts, f!.web]),
        [
          ['call.started', 'episode-1', 'job-1', true, false, false],
          ['call.finished', 'episode-1', 'job-1', true, false, false],
        ],
      );
      assert.ok(entries[1].fields!.outputTokens);
    },
  );

  test(`${name}: a conversation runs two turns and reports no end when the app closes it`, unixOnly, async () => {
    const { events, session, turn } = converse('turns');
    await turn('Remember 815.');
    await turn('Which number?');
    assert.deepEqual(textsOf(events), ['Got it, 815.', '815.']);
    session.close();
    await pause(200);
    assert.deepEqual(endsOf(events), [
      { type: 'done', ended: false },
      { type: 'done', ended: false },
    ]);
  });

  test(`${name}: a failed turn keeps the conversation`, unixOnly, async () => {
    const { events, session, turn } = converse('failedTurn');
    await turn('One.');
    await turn('Two.');
    session.close();
    assert.deepEqual(endsOf(events), [
      { type: 'error', kind: 'failed', message: 'Overloaded', ended: false },
      { type: 'done', ended: false },
    ]);
  });

  test(`${name}: cancel ends a call at once`, unixOnly, async () => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 100);
    const { reply, tookMs, logger } = await ask('slow', { signal: stop.signal });
    assert.equal(reasonOf(reply), 'cancelled');
    assert.ok(tookMs < 2000, `took ${tookMs} ms`);
    assert.equal(logger.at('warn').length, 0);
  });

  test(`${name}: cancel ends a conversation without an end event`, unixOnly, async () => {
    const { events, session } = converse('slow');
    await pause(100);
    session.cancel();
    await pause(200);
    assert.deepEqual(events, []);
  });

  test(`${name}: a call ends at its time limit`, unixOnly, async () => {
    const { reply, events, tookMs } = await ask('slow', { timeLimitMs: 300 });
    assert.equal(reasonOf(reply), 'timeout');
    assert.ok(tookMs < 2000, `took ${tookMs} ms`);
    assert.deepEqual(
      endsOf(events).map((e) => e.type === 'error' && [e.kind, e.ended]),
      [['timeout', true]],
    );
  });

  test(`${name}: an error of the agent is failed, with its text`, unixOnly, async () => {
    const { reply, events } = await ask('error');
    assert.deepEqual(reply, { ok: false, kind: 'failed', error: 'Overloaded' });
    assert.deepEqual(events.at(-1), { type: 'error', kind: 'failed', message: 'Overloaded', ended: true });
  });

  test(`${name}: a used-up quota has its own kind, in a call and in a turn`, unixOnly, async () => {
    const { reply, events } = await ask('usedUp');
    assert.equal(reasonOf(reply), 'exhausted');
    const last = events.at(-1);
    assert.deepEqual(last?.type === 'error' && [last.kind, last.ended], ['exhausted', true]);
    const { events: heard, session, turn } = converse('usedUpTurn');
    await turn('One.');
    session.close();
    assert.deepEqual(
      endsOf(heard).map((e) => e.type === 'error' && [e.kind, e.ended]),
      [['exhausted', false]],
    );
  });

  // Why: the roster renders an order before it chooses the agent; an agent with other words needs another seam.
  test(`${name}: words the orders like every agent`, () => {
    const { wording } = agentWith('json', new MemoryLogger());
    const skills: SkillName[] = ['companion', 'practice-session', 'material', 'representations', 'lesson'];
    assert.deepEqual(
      skills.map((skill) => wording.skill(skill)),
      skills.map((skill) => agentWording.skill(skill)),
    );
    assert.equal(wording.jsonOnly, agentWording.jsonOnly);
  });

  test(`${name}: a missing login and a missing program are setup problems`, unixOnly, async () => {
    assert.equal(reasonOf((await ask('login')).reply), 'notLoggedIn');
    assert.equal(reasonOf((await ask('missing')).reply), 'notFound');
    const { events, nextEnd } = converse('missing');
    await nextEnd();
    assert.deepEqual(
      events.map((e) => e.type === 'error' && [e.setup, e.ended]),
      [['notFound', true]],
    );
  });
}

for (const [name, agentWith] of [
  ['Claude', claude],
  ['Codex', codex],
] as const)
  test(`${name}: the reply and the turn say when the quota is back`, unixOnly, async () => {
    const reset = new Date(RESET_S * 1000).toISOString();
    const task = { kind: 'test', instructions: 'Answer.', prompt: PROMPT, folder } as const;
    const reply = await agentWith('usedUp', new MemoryLogger()).ask(task);
    assert.equal(!reply.ok && reply.resetsAt, reset);
  });

test('Claude: after a refusal any error is a used-up quota, but not while paid overage goes on', unixOnly, async () => {
  for (const [more, kind] of [
    [{}, 'exhausted'],
    [{ isUsingOverage: false }, 'exhausted'],
    [{ isUsingOverage: true }, 'failed'],
  ] as const) {
    const command = claudeScript(`${say(claudeRefusal(more), claudeResult('Overloaded', true))}\nexit 1`);
    const reply = await askClaude({ kind: 'test', instructions: 'Answer.', prompt: PROMPT, folder, command });
    assert.equal(reasonOf(reply), kind, JSON.stringify(more));
  }
});

test('Claude: a crash after a good turn is no used-up quota', unixOnly, async () => {
  const events: AgentEvent[] = [];
  await new Promise<void>((resolve) => {
    const session = startConversation({
      kind: 'talk',
      kidId: KID,
      instructions: 'Talk.',
      folder,
      access: {},
      command: claudeScript(`read -r a\n${say(claudeRefusal(), claudeResult('815.'))}\nexit 3`),
      onEvent: (e) => {
        events.push(e);
        if (e.type === 'error') resolve();
      },
    });
    session.send('One.');
  });
  assert.deepEqual(
    endsOf(events).map((e) => (e.type === 'error' ? [e.kind, e.ended] : e.type)),
    ['done', ['failed', true]],
  );
});
