import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { GoalEvent } from '../../domain/goals/events.ts';
import type { LessonEvent } from '../../domain/lessons/events.ts';
import type { MaterialEvent } from '../../domain/material/events.ts';
import type { RepresentationEvent } from '../../domain/representations/events.ts';
import type { TopicEvent } from '../../domain/topics/events.ts';
import { eventText } from './eventText.ts';

test('every topic event has its sentence for Ibis', () => {
  const sentences = [
    eventText({ type: 'TopicAdded', topicId: 'tp-1', name: 'Brüche', subject: 'ma' } as TopicEvent),
    eventText({ type: 'TopicRenamed', topicId: 'tp-1', before: 'B', name: 'Brüche', status: 'active' } as TopicEvent),
    eventText({ type: 'TopicStatusChanged', topicId: 'tp-1', name: 'Brüche', status: 'done' } as TopicEvent),
    eventText({
      type: 'TopicMerged',
      fromId: 'tp-1',
      fromName: 'A',
      intoId: 'tp-2',
      intoName: 'B',
      reason: 'kid',
    } as TopicEvent),
    eventText({ type: 'MaterialMoved', materialId: 'm-1', topicId: 'tp-2' } as TopicEvent),
  ];
  assert.deepEqual(sentences, [
    'Kid added topic «Brüche» (tp-1) to subject ma.',
    'Kid changed topic tp-1: now «Brüche», active.',
    'Kid changed topic tp-1: now «Brüche», done (only for repeating).',
    'Kid merged topic «A» (tp-1) into «B» (tp-2); its material, words and tasks moved along.',
    'Kid moved material m-1 to topic tp-2.',
  ]);
  assert.match(
    eventText({
      type: 'TopicMerged',
      fromId: 'tp-1',
      fromName: 'A',
      intoId: 'tp-2',
      intoName: 'B',
      reason: 'materialLeft',
    } as TopicEvent)!,
    /lost its material/,
  );
  assert.match(
    eventText({ type: 'TopicRemoved', topicId: 'tp-1', name: 'A', removed: ['tp-0'] } as TopicEvent)!,
    /removed.*tp-0/,
  );
});

test('the events of the entry points that are not moved yet keep the sentences Ibis knows', () => {
  const text = (e: object) => eventText(e as never);
  assert.equal(
    text({ type: 'ProfileChanged', nickname: 'Kim', maxMinutes: 40 }),
    'The profile was changed: name "Kim", at most 40 minutes per day.',
  );
  assert.equal(
    text({
      type: 'PracticeFinished',
      right: 3,
      total: 5,
      mode: 'mixed',
      subjectName: 'Mathe',
      covers: 'topics "Brüche"',
    }),
    'Kid practised alone: 3 of 5 right (mixed, Mathe, topics "Brüche").',
  );
  assert.equal(text({ type: 'SubjectAdded', subjectId: 'nmg', name: 'NMG' }), 'Kid added subject «NMG» (nmg).');
  assert.equal(
    text({ type: 'MaterialCorrected', materialId: 'm-1', jobId: 'j-1', subject: null }),
    'Kid corrected material m-1 (job j-1): subject none, topic made on approval.',
  );
  assert.equal(
    text({ type: 'ExercisesRequested', topicId: 'tp-1', jobId: 'j-2' }),
    'Kid asked for new exercises for topic tp-1 (job j-2).',
  );
  assert.equal(
    text({ type: 'WorksheetMade', sheetId: 'ws-1', code: 'ABC', title: 'Brüche', stepId: 's-1' }),
    'Kid made worksheet ABC (ws-1) «Brüche» by hand for step s-1.',
  );
  assert.equal(
    text({ type: 'PlanWritten', goalId: 'g-1', title: 'Unité 2', steps: 4 }),
    'The plan of goal "Unité 2" (g-1) was written: 4 steps.',
  );
});

test('each event is the sentence Ibis read before the mediator, word for word', () => {
  const sentences: [GoalEvent, string][] = [
    [
      {
        type: 'GoalAdded',
        goalId: 'g1',
        title: 'Prüfung',
        date: '2026-12-17',
        newTopics: [{ id: 'tp-1', name: 'Unité 3' }],
        steps: 5,
      },
      'Kid added goal "Prüfung" (g1) for 2026-12-17 with the new topic(s) «Unité 3» (tp-1). A first plan with 5 steps was made by the fixed rule.',
    ],
    [
      { type: 'GoalAdded', goalId: 'g2', title: 'Thema', newTopics: [], steps: 4 },
      'Kid added goal "Thema" (g2). A first plan with 4 steps was made by the fixed rule.',
    ],
    [
      {
        type: 'GoalChanged',
        goalId: 'g1',
        before: { title: 'A', date: '2026-12-17', topicIds: ['tp-1', 'tp-2'] },
        after: { title: 'B', date: undefined, topicIds: ['tp-2'] },
        newTopics: [{ id: 'tp-3', name: 'Neu' }],
        removedSteps: 2,
      },
      'Kid changed goal "B" (g1): title "A" → "B", date 2026-12-17 → none, topicIds [tp-1, tp-2] → [tp-2], new topic(s) «Neu» (tp-3). 2 open steps on or after the new date were removed. Check the plan and re-plan if needed.',
    ],
    [
      {
        type: 'GoalChanged',
        goalId: 'g1',
        before: { title: 'A', topicIds: [] },
        after: { title: 'A', topicIds: [] },
        newTopics: [],
        removedSteps: 0,
      },
      'Kid changed goal "A" (g1). Check the plan and re-plan if needed.',
    ],
    [{ type: 'GoalRemoved', goalId: 'g1', title: 'A' }, 'Kid deleted goal "A" (g1). Its open steps are gone.'],
    [
      { type: 'PlanStepChanged', stepId: 's1', title: 'Üben', change: 'ticked off' },
      'Kid ticked off step "Üben" (s1).',
    ],
    [
      { type: 'PlanStepChanged', stepId: 's1', title: 'Üben', change: 'moved', date: '2026-12-11' },
      'Kid moved to 2026-12-11 step "Üben" (s1).',
    ],
    [
      { type: 'HomeworkAdded', appointmentId: 'a2', title: 'S. 31', date: '2026-12-11' },
      'Kid added homework "S. 31" for 2026-12-11.',
    ],
    [
      { type: 'AppointmentDeleted', appointmentId: 'a1', kind: 'exam', title: 'Prüfung', date: '2026-12-17' },
      'Kid deleted the exam "Prüfung" on 2026-12-17.',
    ],
  ];
  for (const [event, sentence] of sentences) assert.equal(eventText(event), sentence);
  assert.equal(eventText({ type: 'Unknown' }), undefined);
});

test('a report about a figure and a new template version have their sentences for Ibis', () => {
  const reported = eventText({
    type: 'RepresentationMismatchReported',
    taskId: 't-1',
    jobId: 'job-1',
    by: 'kid',
    photo: true,
  } as RepresentationEvent);
  assert.match(reported!, /looks different/);
  assert.match(reported!, /photo/);
  const approved = eventText({
    type: 'RepresentationApproved',
    jobId: 'job-1',
    templates: [{ id: 'rt-1', version: 2 }],
    upgraded: 3,
  } as RepresentationEvent);
  assert.match(approved!, /3 task\(s\)/);
});

test('Ibis hears of finds and of the parents decision, never the address', () => {
  const texts = [
    eventText({
      type: 'SourcesFound',
      jobId: 'job-1',
      subject: 'ma',
      topicId: 'tp-b',
      count: 2,
      byParents: false,
    } as MaterialEvent),
    eventText({ type: 'SourcesFound', jobId: 'job-1', subject: 'ma', count: 0, byParents: true } as MaterialEvent),
    eventText({
      type: 'SourceApproved',
      materialId: 'm-1',
      title: 'Brüche',
      subject: 'ma',
      by: 'parents',
    } as MaterialEvent),
    eventText({ type: 'SourceRejected', subject: 'ma', topicId: 'tp-b' } as MaterialEvent),
  ];
  assert.ok(texts.every((t) => t && !t.includes('http')));
  assert.match(texts[0]!, /2 source\(s\).*wait for the parents/);
  assert.match(texts[2]!, /parents approved.*m-1/);
  assert.match(texts[3]!, /said no/);
});

test('Ibis hears when a lesson is ready, withdrawn, answered and finished', () => {
  const lesson = { lessonId: 'ls-1', topicId: 'tp-a', title: 'Die Familie' };
  const texts = [
    eventText({ type: 'LessonReady', ...lesson, by: 'app' } as LessonEvent),
    eventText({ type: 'LessonReady', ...lesson, by: 'parents' } as LessonEvent),
    eventText({ type: 'LessonWithdrawn', ...lesson } as LessonEvent),
    eventText({ type: 'LessonAnswered', lessonId: 'ls-1', topicId: 'tp-a', block: 2, correct: false } as LessonEvent),
    eventText({ type: 'LessonFinished', ...lesson } as LessonEvent),
  ];
  assert.match(texts[0]!, /«Die Familie» \(ls-1\).*ready, shown directly.*show_lesson/);
  assert.doesNotMatch(texts[1]!, /shown directly/);
  assert.match(texts[2]!, /withdrew.*Do not offer it again/);
  assert.equal(texts[3], 'Kid answered question 2 of lesson ls-1 wrong.');
  assert.match(texts[4]!, /finished lesson.*Practise the topic next/);
});

test('Ibis hears when a reference sheet gets a new version or is withdrawn', () => {
  const sheet = { referenceId: 'rf-1', topicId: 'tp-a', title: 'Die Familie' };
  const texts = [
    eventText({ type: 'ReferenceUpdated', ...sheet, version: 2, by: 'app' } as LessonEvent),
    eventText({ type: 'ReferenceUpdated', ...sheet, version: 1, by: 'parents' } as LessonEvent),
    eventText({ type: 'ReferenceWithdrawn', ...sheet } as LessonEvent),
  ];
  assert.match(texts[0]!, /Version 2 .*«Die Familie».*shown directly.*open_page reference/);
  assert.doesNotMatch(texts[1]!, /shown directly/);
  assert.match(texts[2]!, /withdrawn/);
});
