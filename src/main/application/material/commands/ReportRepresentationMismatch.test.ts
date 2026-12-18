import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { KID, representationWorld } from '../../../../../test/fakes/representationWorld.ts';
import { eventText } from '../../../application/conversation/eventText.ts';
import { DecideJobCommand } from '../../jobs/commands/DecideJob.ts';
import { RecordJobResultCommand } from '../../jobs/commands/RecordJobResult.ts';
import { GetRevisionPromptQuery } from '../../jobs/queries/GetRevisionPrompt.ts';
import { ALREADY_REPORTED, NO_FIGURE, ReportRepresentationMismatchCommand } from './ReportRepresentationMismatch.ts';

const linked = (n: number) => ({ template: NUMBER_LINE, values: { to: n }, source: { id: 'rt-1', version: 1 } });

function reported() {
  const w = representationWorld();
  w.library.approve('rt-1', 'Zahlenstrahl', NUMBER_LINE);
  w.addTask({ id: 't-1', representation: linked(40), original: 'job-0-0.png', materialId: 'm-1' });
  w.content.materials.files.push({ id: 'm-1', source: 'file', files: ['0~blatt.jpg'], jobId: 'job-0', created: '' });
  w.addTask({ id: 't-2', representation: linked(90) });
  w.addTask({ id: 't-3' });
  w.material.originals.set('job-0-0.png', new Uint8Array([9]));
  const report = (taskId = 't-1', photo?: unknown) =>
    w.mediator.send(ReportRepresentationMismatchCommand, { kidId: KID, taskId, by: 'kid', photo });
  return { w, report };
}

test('"looks different from school" queues a revision job, and Ibis hears it', async () => {
  const { w, report } = reported();
  w.actor.actor = 'kid';
  await report('t-1', [{ name: 'heft.jpg', bytes: new ArrayBuffer(4) }]);
  const job = w.content.jobs.find((j) => j.kind === 'representation')!;
  assert.equal(job.status, 'running');
  assert.deepEqual(job.revision, {
    taskId: 't-1',
    templateId: 'rt-1',
    version: 1,
    photo: '1~heft.jpg',
    files: ['0~blatt.jpg', '1~heft.jpg'],
  });
  assert.match(eventText(w.raised().find((e) => e.type === 'RepresentationMismatchReported')!)!, /looks different/);
  await assert.rejects(report('t-1'), new RegExp(ALREADY_REPORTED));
  await assert.rejects(report('t-3'), new RegExp(NO_FIGURE));
});

test('a report on a variant revises the template of its base task', async () => {
  const { w, report } = reported();
  w.actor.actor = 'kid';
  await report('t-2~v4');
  const job = w.content.jobs.find((j) => j.kind === 'representation')!;
  assert.deepEqual(job.revision, { taskId: 't-2', templateId: 'rt-1', version: 1 });
  await assert.rejects(report('t-2'), new RegExp(ALREADY_REPORTED));
});

test('the parents report only with their password', async () => {
  const { w } = reported();
  w.actor.actor = 'kid';
  w.actor.parentsOpen = false;
  await assert.rejects(
    w.mediator.send(ReportRepresentationMismatchCommand, { kidId: KID, taskId: 't-1', by: 'parents' }),
  );
});

test('a revision becomes a new version that waits; approving it upgrades the tasks whose values still fit', async () => {
  const { w, report } = reported();
  w.actor.actor = 'kid';
  await report('t-1');
  const job = w.content.jobs.find((j) => j.kind === 'representation')!;
  w.actor.actor = 'app';
  const prompt = await w.mediator.send(GetRevisionPromptQuery, { kidId: KID, jobId: job.id });
  assert.deepEqual([prompt.name, prompt.original, prompt.values], ['Zahlenstrahl', 'job-0-0.png', { to: 40 }]);

  const better = {
    ...NUMBER_LINE,
    params: { to: { type: 'number', min: 10, max: 50 } },
    alt: 'Zahlenstrahl mit Pfeil',
  };
  await w.mediator.send(RecordJobResultCommand, {
    kidId: KID,
    jobId: job.id,
    answer: { template: better, values: { to: 45 }, summary: 'Pfeil am Ende', keywords: ['Pfeil'] },
    pages: 1,
  });
  const waiting = w.content.jobs.find((j) => j.id === job.id)!;
  assert.equal(waiting.status, 'waiting');
  assert.deepEqual(
    waiting.result?.templates?.map((t) => [t.id, t.version]),
    [['rt-1', 2]],
  );
  assert.equal((await w.library.read()).search(['zahlenstrahl'])[0].version, 1, 'not used before approval');

  w.actor.actor = 'kid';
  await w.mediator.send(DecideJobCommand, { kidId: KID, jobId: job.id, approve: true });
  assert.equal((await w.library.read()).search(['zahlenstrahl'])[0].version, 2);
  const tasks = w.content.tasks;
  assert.deepEqual(
    [
      tasks[0].representation?.values,
      tasks[0].representation?.source?.version,
      tasks[1].representation?.source?.version,
    ],
    [{ to: 45 }, 2, 1],
    'the reported task takes the new values; a task with 90 keeps version 1',
  );
  assert.match(eventText(w.raised().find((e) => e.type === 'RepresentationApproved')!)!, /1 task\(s\)/);
});

test('a report on a word variant finds its task as well', async () => {
  const { w, report } = reported();
  w.actor.actor = 'kid';
  await report('t-2~w1');
  assert.equal(w.content.jobs.find((j) => j.kind === 'representation')!.revision?.taskId, 't-2');
});
