import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { RemoveMaterialFileCommand } from './RemoveMaterialFile.ts';

const KID = 'kim';

function batch(status: 'waiting' | 'approved' | 'running' = 'waiting') {
  const m = materialMediator();
  const result = waitingJob('job-1').result!;
  m.w.jobs.files.set('job-1', {
    ...waitingJob('job-1'),
    status,
    materialId: 'm-1',
    result: {
      ...result,
      words: [
        { question: 'la mère', answer: 'die Mutter', file: '1~a.jpg' },
        { question: 'le père', answer: 'der Vater', file: '2~b.jpg' },
        { question: 'la sœur', answer: 'die Schwester' },
      ],
      files: [{ file: '2~b.jpg', problem: 'unscharf' }],
    },
  });
  m.mw.materials.files.push({
    id: 'm-1',
    source: 'file',
    files: ['1~a.jpg', '2~b.jpg'],
    jobId: 'job-1',
    created: TODAY,
  });
  return m;
}

const remove = (m: ReturnType<typeof batch>, file: string) =>
  m.mediator.send(RemoveMaterialFileCommand, { kidId: KID, materialId: 'm-1', file });

test('the parents take one file out of a batch before approval, with what came from it', async () => {
  const m = batch();
  await assert.rejects(remove(m, '2~b.jpg'), /Eltern/);
  m.w.actor.parentsOpen = true;
  await remove(m, '2~b.jpg');
  const job = m.w.jobs.files.get('job-1')!;
  assert.deepEqual(
    job.result!.words.map((w) => w.question),
    ['la mère', 'la sœur'],
  );
  assert.deepEqual(job.result!.files, []);
  assert.deepEqual(m.mw.materials.files[0].files, ['1~a.jpg']);
  assert.equal(job.status, 'waiting');
});

test('taking out the last file withdraws the material', async () => {
  const m = batch();
  m.w.actor.parentsOpen = true;
  await remove(m, '2~b.jpg');
  await remove(m, '1~a.jpg');
  assert.equal(m.w.jobs.files.get('job-1')!.status, 'rejected');
});

test('files change only before approval and only when they belong to the material', async () => {
  const approved = batch('approved');
  approved.w.actor.parentsOpen = true;
  await assert.rejects(remove(approved, '1~a.jpg'), /vor der Freigabe/);
  const running = batch('running');
  running.w.actor.parentsOpen = true;
  await assert.rejects(remove(running, '1~a.jpg'), /liest dieses Material noch/);
  const other = batch();
  other.w.actor.parentsOpen = true;
  await assert.rejects(remove(other, 'x.jpg'), /gehört nicht mehr/);
});
