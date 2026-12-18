import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { newLesson } from '../../../../../test/fakes/lessons.ts';
import { GetTalkOverviewQuery } from './GetTalkOverview.ts';
import { ListIbisWorksheetsQuery } from './ListIbisWorksheets.ts';

const EVENT = { at: '2026-12-07T09:00:00.000Z', text: 'Kid added homework' };

test('the overview gives the talk the kid, the journal and the new events', async () => {
  const w = ibisWorld();
  w.journal.push({ at: '2026-12-06T10:00:00.000Z', kind: 'talk', text: 'Kim mag Französisch.' });
  w.ibisEvents.push(EVENT);
  const overview = (await w.tool(GetTalkOverviewQuery, {})) as {
    kid: { nickname: string };
    page: string;
    journal: string[];
    newEvents: string[];
    goals: { id: string; readiness: { total: number; neverPractised: number; enough: boolean } }[];
  };
  assert.equal(overview.kid.nickname, 'Kim');
  assert.deepEqual(
    overview.goals.map((g) => [g.id, g.readiness.total, g.readiness.neverPractised, g.readiness.enough]),
    [['g-1', 3, 3, false]],
    'every goal shows how ready the kid is',
  );
  assert.deepEqual(overview.journal, ['2026-12-06 talk: Kim mag Französisch.']);
  assert.deepEqual(overview.newEvents, ['Kid added homework']);
  assert.ok(await w.tool(ListIbisWorksheetsQuery, {}));
});

test('the overview only notes the events on the talk and leaves them until they are handed over', async () => {
  const w = ibisWorld();
  w.ibisEvents.push(EVENT);
  await w.tool(GetTalkOverviewQuery, {});
  assert.deepEqual(w.talk.shownEvents, [EVENT]);
  assert.deepEqual(w.ibisEvents, [EVENT]);
  const again = (await w.tool(GetTalkOverviewQuery, {})) as { newEvents: string[] };
  assert.deepEqual(again.newEvents, ['Kid added homework']);
});

test('each subject in the overview has its mission in one sentence, «Später» and the open gaps', async () => {
  const w = ibisWorld();
  w.workspace.missions.files.set(KID, {
    fr: { why: 'Ferien in Paris. Und mehr.', success: ['x'], notNow: [], frame: [], confirmedBy: 'kid', updated: '' },
    ma: { postponed: '2026-12-01' },
  });
  const overview = (await w.tool(GetTalkOverviewQuery, {})) as {
    kid: { about: string };
    subjects: { id: string; mission: string | null; missionPostponed: string | null; openGaps: number }[];
  };
  assert.equal(overview.kid.about, '');
  assert.deepEqual(
    overview.subjects.map((s) => [s.id, s.mission, s.missionPostponed, s.openGaps]),
    [
      ['fr', 'Ferien in Paris.', null, 2],
      ['ma', null, '2026-12-01', 1],
    ],
  );
});

test('the overview recommends a lesson only for the topics where one is advised', async () => {
  const w = ibisWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1', { topicId: 'tp-a' }), status: 'ready', progress: { solved: [] } }]);
  const overview = (await w.tool(GetTalkOverviewQuery, {})) as {
    subjects: { id: string; topics: { id: string; lesson?: object }[] }[];
  };
  const topics = overview.subjects.find((s) => s.id === 'fr')?.topics ?? [];
  assert.deepEqual(topics.find((t) => t.id === 'tp-a')?.lesson, { recommend: 'new', lessonId: 'ls-1' });
  assert.ok(!('lesson' in (topics.find((t) => t.id === 'tp-b') ?? {})));
});

test('the overview lists the homework photos that are read and open', async () => {
  const w = ibisWorld();
  w.jobs.files.set('job-hw', homeworkJob(['3 + 4 =']));
  w.jobs.files.set('job-no', homeworkJob(['3 + 4 ='], { id: 'job-no', status: 'rejected' }));
  w.jobs.files.set('job-old', homeworkJob(['3 + 4 ='], { id: 'job-old', created: '2026-10-01T08:00:00.000Z' }));
  const overview = (await w.tool(GetTalkOverviewQuery, {})) as { homeworkPhotos: object[] };
  assert.deepEqual(overview.homeworkPhotos, [{ jobId: 'job-hw', title: 'Rechnen', date: '2026-12-07' }]);
});
