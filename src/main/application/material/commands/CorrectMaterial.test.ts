// CorrectMaterial.test.ts – Correcting material through the real behaviors: Ibis hears only the kid's corrections,
// approved material moved to another subject takes its content along.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import type { Subject } from '../../../domain/kids/types.ts';
import { CorrectMaterialCommand } from './CorrectMaterial.ts';

const KID = 'kim';

test('a correction tells Ibis only when the kid made it; approved material is for the parents', async () => {
  const { w, mw, mediator, events, raised } = materialMediator();
  w.jobs.files.set('job-1', waitingJob('job-1'));
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  const entry = await mediator.send(CorrectMaterialCommand, {
    kidId: KID,
    materialId: 'm-1',
    change: { topicName: 'Familie' },
  });
  assert.deepEqual([entry.subject, entry.topicId], ['fr', undefined]);
  assert.equal(w.jobs.files.get('job-1')!.suggestedTopic, 'Familie');
  assert.deepEqual(raised(), ['MaterialCorrected']);
  events.written.length = 0;
  w.actor.parentsOpen = true;
  await mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: 'm-1', change: { subject: 'fr' } });
  assert.deepEqual(raised(), []);
  w.actor.parentsOpen = false;
  w.jobs.files.set('job-1', { ...w.jobs.files.get('job-1')!, status: 'approved', topicId: 'tp-a' });
  await assert.rejects(
    mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: 'm-1', change: { subject: 'fr' } }),
    { message: 'Nur die Eltern können freigegebenes Material ändern.' },
  );
  await assert.rejects(
    mediator.send(CorrectMaterialCommand, { kidId: KID, materialId: 'm-gone', change: {} }),
    /gibt es nicht mehr/,
  );
});

test('approved material moved to another subject takes its content, count and topic name along', async () => {
  const { w, mw, mediator } = materialMediator();
  const subjects: Subject[] = [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 1, stumblingBlocks: [], material: 1 },
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 1, stumblingBlocks: [], material: 0 },
  ];
  w.record.content.subjects = subjects;
  w.jobs.files.set('job-1', { ...waitingJob('job-1'), status: 'approved', topicId: 'tp-a' });
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  w.actor.parentsOpen = true;
  const entry = await mediator.send(CorrectMaterialCommand, {
    kidId: KID,
    materialId: 'm-1',
    change: { subject: 'ma' },
  });
  const made = w.topics.topics.find((t) => t.subject === 'ma')!;
  assert.deepEqual([entry.subject, entry.topicId, made.name], ['ma', made.id, 'tp-a']);
  assert.deepEqual(mw.store.moved, [{ materialId: 'm-1', to: { subjectId: 'ma', topicId: made.id } }]);
  const counts = Object.fromEntries((w.record.content.subjects as Subject[]).map((s) => [s.id, s.material]));
  assert.deepEqual([counts.fr, counts.ma], [0, 1]);
});
