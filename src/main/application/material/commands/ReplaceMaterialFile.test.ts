import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { ReplaceMaterialFileCommand } from './ReplaceMaterialFile.ts';

const KID = 'kim';
const upload = (name: string) => ({ name, bytes: new ArrayBuffer(3) });

test('a new photo takes the place of a file with a problem, and the whole batch is read again as one job', async () => {
  const m = materialMediator();
  m.w.jobs.files.set('job-1', { ...waitingJob('job-1'), status: 'failed', error: 'kaputt', materialId: 'm-1' });
  m.mw.materials.files.push({
    id: 'm-1',
    source: 'file',
    files: ['1~a.jpg', '2~b.jpg'],
    jobId: 'job-1',
    created: TODAY,
  });
  m.w.actor.parentsOpen = true;
  const send = (files: unknown[]) =>
    m.mediator.send(ReplaceMaterialFileCommand, { kidId: KID, materialId: 'm-1', file: '2~b.jpg', upload: files });
  await assert.rejects(send([upload('c.jpg'), upload('d.jpg')]), /genau eine Datei/);
  await send([upload('neu.jpg')]);
  const job = m.w.jobs.files.get('job-1')!;
  assert.deepEqual([job.status, job.error, job.result, job.attempts], ['running', undefined, undefined, 0]);
  assert.deepEqual(m.mw.materials.files[0].files, ['1~a.jpg', '1~neu.jpg']);
  assert.deepEqual(m.started, ['job-1']);
  assert.deepEqual(m.mw.store.saved, ['1~neu.jpg']);
});
