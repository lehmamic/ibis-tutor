import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { conversationOrders } from '../src/main/application/conversation/orders.ts';
import { exercisesOrder } from '../src/main/application/jobs/queries/GetExercisesPrompt.ts';
import { chosenText, materialOrder } from '../src/main/application/jobs/queries/GetMaterialPrompt.ts';
import { revisionOrder } from '../src/main/application/jobs/queries/GetRevisionPrompt.ts';
import { AVATAR_INSTRUCTIONS } from '../src/main/application/kids/commands/DrawAvatar.ts';
import { lessonOrder } from '../src/main/application/lessons/queries/GetLessonPrompt.ts';
import { referenceOrder } from '../src/main/application/lessons/queries/GetReferencePrompt.ts';
import { sourceSearchOrder } from '../src/main/application/sources/queries/GetSourceSearchPrompt.ts';
import { diagnosisOrder } from '../src/main/application/worksheets/queries/GetSheetDiagnosisPrompt.ts';
import { worksheetCheckOrder } from '../src/main/application/worksheets/queries/GetWorksheetCheckPrompt.ts';
import type { Job } from '../src/main/domain/material/types.ts';
import { agentWording } from '../src/main/infrastructure/agents/shared/agentWording.ts';

// Why a fixture: it holds the texts as they were in the infrastructure before CA 25 (with the skill names of ADR 028),
// so moving the orders into the application changed no byte of what Claude reads.
const golden: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'agentOrders.json'), 'utf8'),
);

const w = agentWording;
const job = (over: Partial<Job>): Job => ({ id: 'job-1', ...over }) as Job;
const material = materialOrder(job({}), { subjects: [], topics: [], goals: [] });
const talk = conversationOrders(w);

const rendered: Record<string, string> = {
  material: material.instructions(w, false),
  materialWithLibrary: material.instructions(w, true),
  homework: materialOrder(job({ kind: 'photo-reading' }), { subjects: [], topics: [], goals: [] }).instructions(
    w,
    true,
  ),
  revision: revisionOrder.instructions(w),
  sourceSearch: sourceSearchOrder(w),
  lesson: lessonOrder(w),
  reference: referenceOrder(w),
  diagnosis: diagnosisOrder(w),
  avatar: AVATAR_INSTRUCTIONS,
  exercises: exercisesOrder(10, undefined)(w),
  exercisesInTopic: exercisesOrder(9, 'Brüche')(w),
  exercisesFromHomework: exercisesOrder(9, 'Brüche', true)(w),
  worksheetCheck: worksheetCheckOrder(w),
  chosenNone: chosenText(job({})),
  chosenSubject: chosenText(job({ chosen: 'subject', subjectId: 'ma', subject: 'Mathe' })),
  chosenTopic: chosenText(job({ chosen: 'topic', subjectId: 'ma', subject: 'Mathe', topicId: 'tp-1' })),
  chosenNewTopic: chosenText(job({ chosen: 'topic', subjectId: 'ma', subject: 'Mathe', suggestedTopic: 'Brüche' })),
  chosenNewSubject: chosenText(job({ chosen: 'subject', suggestedSubject: 'Werken' })),
  talk: talk.talk,
  practice: talk.practice,
  greet: talk.greet('plan'),
  warm: talk.warm,
  fresh: talk.fresh,
  note: talk.note,
};

test('every agent order reads byte for byte as before it moved into the application', () => {
  assert.deepEqual(Object.keys(rendered).sort(), Object.keys(golden).sort());
  for (const [name, text] of Object.entries(rendered)) assert.equal(text, golden[name], name);
});

test('the orders name no agent: skill names and the answer format come from the wording', () => {
  const neutral = { skill: (name: string) => `<${name}>`, jsonOnly: '<json>' };
  for (const order of [lessonOrder, referenceOrder, diagnosisOrder, worksheetCheckOrder, sourceSearchOrder])
    assert.doesNotMatch(order(neutral), /ibis:|JSON only/);
  assert.doesNotMatch(conversationOrders(neutral).talk, /ibis:/);
});
