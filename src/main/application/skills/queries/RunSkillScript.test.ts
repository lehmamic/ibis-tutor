import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { FakeIbisSessions } from '../../../../../test/fakes/ibis.ts';
import type { ISkillScripts, SkillScriptOrder, SkillScriptResult } from '../../abstractions/ISkillScripts.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { RunSkillScriptQuery, RunSkillScriptQueryHandler, SKILL_SCRIPT_LIMITS } from './RunSkillScript.ts';

const KID = 'kim';

class FakeScripts implements ISkillScripts {
  readonly orders: SkillScriptOrder[] = [];
  result: SkillScriptResult = { exitCode: 0, timedOut: false, stdout: 'ok', stderr: '', files: [], images: [] };

  available(): boolean {
    return true;
  }

  scratch(): string {
    return '/scratch';
  }

  async run(order: SkillScriptOrder): Promise<SkillScriptResult> {
    this.orders.push(order);
    return this.result;
  }
}

function world() {
  const scripts = new FakeScripts();
  const sessions = new FakeIbisSessions();
  const actor = new FakeActor();
  actor.actor = 'ibis';
  const mediator = createMediator(
    [register(RunSkillScriptQuery, new RunSkillScriptQueryHandler({ scripts }))],
    standardBehaviors({
      conversations: sessions,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { scripts, sessions, mediator };
}

test('a live episode runs a skill script and gets exit code, output, files and pictures', async () => {
  const { scripts, sessions, mediator } = world();
  const { token } = sessions.openJob(KID, 'job-1');
  scripts.result = {
    exitCode: 0,
    timedOut: false,
    stdout: 'status: PASS',
    stderr: 'warning',
    files: ['/scratch/plot.png'],
    images: [{ file: '/scratch/plot.png', data: 'iVBO', mimeType: 'image/png' }],
  };
  const out = await mediator.send(RunSkillScriptQuery, {
    kidId: KID,
    token,
    skill: 'solve-math-rigorously',
    script: 'math_verify.py',
    args: ['equiv', 'x+x', '2*x'],
  });
  assert.deepEqual(scripts.orders, [
    { kidId: KID, skill: 'solve-math-rigorously', script: 'math_verify.py', args: ['equiv', 'x+x', '2*x'] },
  ]);
  assert.match(out.text, /Exit code: 0/);
  assert.match(out.text, /status: PASS/);
  assert.match(out.text, /stderr:\nwarning/);
  assert.match(out.text, /\/scratch\/plot\.png/);
  assert.deepEqual(out.images, [{ data: 'iVBO', mimeType: 'image/png' }]);
});

test('a script that ran too long says so', async () => {
  const { scripts, sessions, mediator } = world();
  const { token } = sessions.openJob(KID, 'job-1');
  scripts.result = { exitCode: null, timedOut: true, stdout: '', stderr: '', files: [], images: [] };
  const out = await mediator.send(RunSkillScriptQuery, { kidId: KID, token, skill: 's', script: 'a.py', args: [] });
  assert.match(out.text, /ran too long/);
});

test('paths, shell syntax, too many or too long arguments and NUL bytes are refused before any script runs', async () => {
  const { scripts, sessions, mediator } = world();
  const { token } = sessions.openJob(KID, 'job-1');
  const send = (over: Record<string, unknown>) =>
    mediator.send(RunSkillScriptQuery, {
      kidId: KID,
      token,
      skill: 'solve-math-rigorously',
      script: 'math_verify.py',
      args: [],
      ...over,
    });
  for (const skill of ['..', '../x', '/etc', 'Solve', 'a/b', ''])
    await assert.rejects(send({ skill }), Error, `skill ${skill}`);
  for (const script of [
    '../x.py',
    '/usr/bin/python3',
    'scripts/math_verify.py',
    'bootstrap_env.sh',
    'a.py; rm -rf /',
    '$(id).py',
    '.hidden.py',
  ])
    await assert.rejects(send({ script }), Error, `script ${script}`);
  await assert.rejects(send({ args: Array(SKILL_SCRIPT_LIMITS.args + 1).fill('a') }));
  await assert.rejects(send({ args: ['a'.repeat(SKILL_SCRIPT_LIMITS.arg + 1)] }));
  await assert.rejects(send({ args: ['a\0b'] }));
  assert.equal(scripts.orders.length, 0);
});

test('an ended episode or another kid runs no script', async () => {
  const { scripts, sessions, mediator } = world();
  const episode = sessions.openJob(KID, 'job-1');
  const order = { skill: 's', script: 'a.py', args: [] };
  await assert.rejects(mediator.send(RunSkillScriptQuery, { kidId: 'other', token: episode.token, ...order }));
  sessions.end(episode.token);
  await assert.rejects(mediator.send(RunSkillScriptQuery, { kidId: KID, token: episode.token, ...order }));
  assert.equal(scripts.orders.length, 0);
});
