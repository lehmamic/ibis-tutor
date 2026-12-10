// MaterialEntry.test.ts – The rules of one material (MaterialEntry), without files: who may correct it when, subject
// and topic by id or by name, what a person chose wins, a goal of another subject falls away, and a withdrawal.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { waitingJob } from '../../../../test/fakes/practice.ts';
import { subject } from '../../../../test/fakes/subjects.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { SUBJECT_PALETTE } from '../../application/subjects/palette.ts';
import { GoalBook } from '../goals/GoalBook.ts';
import { SubjectList } from '../subjects/SubjectList.ts';
import { TopicBook } from '../topics/TopicBook.ts';
import { type CorrectionContext, MaterialEntry } from './MaterialEntry.ts';
import { MaterialJob } from './MaterialJob.ts';
import type { Job, MaterialFile } from './types.ts';

const KID = 'kim';

const FILE: MaterialFile = {
  id: 'm-1',
  source: 'text',
  files: [],
  text: 'Familie',
  jobId: 'job-1',
  created: '2026-12-07T08:00:00.000Z',
};

function entry(job: Partial<Job> = {}) {
  let n = 0;
  const ctx = (by: CorrectionContext['by']): CorrectionContext => ({
    by,
    subjects: SubjectList.restore(KID, [subject('fr', 'Französisch'), subject('ma', 'Mathe')]),
    topics: TopicBook.restore(KID, [
      topic('tp-a', 'fr', { name: 'Familie', fromMaterial: true }),
      topic('tp-m', 'ma', { name: 'Brüche' }),
    ]),
    goals: GoalBook.restore(KID, {
      goals: [
        {
          id: 'g-fr',
          title: 'Unité',
          subject: 'fr',
          kind: 'topic',
          topics: [],
          status: 'active',
          created: '2026-12-01',
        },
      ],
      plan: [],
      appointments: [],
    }),
    palette: SUBJECT_PALETTE,
    fresh: () => ({ id: 'tp-new-' + ++n, created: '2026-12-07T08:00:00.000Z' }),
  });
  return { e: MaterialEntry.restore(KID, FILE, MaterialJob.restore(KID, waitingJob('job-1', job))), ctx };
}

test('the kid corrects waiting or failed material; approved material only the parents; running material nobody', () => {
  const { e, ctx } = entry({ status: 'approved' });
  assert.throws(() => e.correct({ subject: 'ma' }, ctx('kid')), /Nur die Eltern/);
  assert.throws(() => entry({ status: 'running' }).e.correct({}, ctx('parents')), /liest dieses Material noch/);
  assert.throws(() => MaterialEntry.restore(KID, FILE, null).correct({}, ctx('parents')), /fehlt/);
  const failed = entry({ status: 'failed' });
  failed.e.correct({ topics: ['Familie'] }, failed.ctx('kid'));
  assert.deepEqual(failed.e.view().topics, ['Familie']);
});

test("waiting material: a typed subject waits for approval; the topic goes along by its name; the kid's choice is told", () => {
  const { e, ctx } = entry({ topicId: 'tp-a', goalId: 'g-fr' });
  const done = e.correct({ subjectName: 'Geschichte' }, ctx('kid'));
  const job = e.job!.state;
  assert.deepEqual(
    [job.subjectId, job.suggestedSubject, job.suggestedTopic, job.topicId, job.chosen, job.goalId],
    ['', 'Geschichte', 'Familie', undefined, 'subject', undefined],
  );
  assert.equal(done.approved, false);
  assert.deepEqual(e.takeEvents(), [{ type: 'MaterialCorrected', materialId: 'm-1', jobId: 'job-1', subject: null }]);
  assert.throws(
    () => entry().e.correct({ topicId: 'tp-m' }, ctx('kid')),
    /Thema gibt es nicht mehr/,
    'a topic of another subject',
  );
  assert.throws(() => entry().e.correct({ topicName: ' ' }, ctx('kid')), /Namen/);
  assert.throws(() => entry().e.correct({ goalId: 'g-gone' }, ctx('kid')), /Lernziel/);
});

test('approved material moved by the parents: the topic is made in the new subject now, and nothing is told to Ibis', () => {
  const { e, ctx } = entry({ status: 'approved', topicId: 'tp-a' });
  const c = ctx('parents');
  const done = e.correct({ subject: 'ma' }, c);
  const made = c.topics.canonical(e.job!.state.topicId)!;
  assert.deepEqual([made.subject, made.name], ['ma', 'Familie']);
  assert.deepEqual(done, { approved: true, moving: true, before: 'fr', oldTopic: 'tp-a' });
  assert.deepEqual(e.takeEvents(), []);
  const other = entry({ status: 'approved', topicId: 'tp-a' });
  const moved = other.e.correct({ topicName: 'Verben', topics: ['Verben', ''] }, other.ctx('parents'));
  assert.deepEqual([moved.moveTo, moved.left, moved.tag], ['tp-new-1', 'tp-a', 'Verben']);
});

test('withdrawn material rejects its job; an entry without a job is removed', () => {
  const { e } = entry({ status: 'approved' });
  e.withdraw();
  assert.deepEqual([e.job!.state.status, e.removed], ['rejected', false]);
  const lost = MaterialEntry.restore(KID, FILE, null);
  lost.withdraw();
  assert.equal(lost.removed, true);
  assert.equal(lost.view().status, 'failed');
});
