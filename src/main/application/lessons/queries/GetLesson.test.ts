import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, LESSON_SOURCE, lessonWorld, newLesson } from '../../../../../test/fakes/lessons.ts';
import { GetLessonQuery } from './GetLesson.ts';

test('the kid sees the lesson up to the open question, with sources and mixed choices but no solutions', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [] } }]);
  const view = await w.mediator.send(GetLessonQuery, { kidId: KID, lessonId: 'ls-1' });
  assert.equal(view.topic, 'tp-a');
  assert.equal(view.mainSource, 'dis donc!, S. 72');
  assert.deepEqual(
    view.blocks.map((b) => b.type),
    ['text', 'question'],
  );
  assert.equal(view.hidden, 2);
  assert.equal(view.questions, 2);
  assert.equal(view.open, 1);
  assert.equal(view.blocks[0].type === 'text' && view.blocks[0].source, 'm-1, S. 72');
  assert.doesNotMatch(JSON.stringify(view), /solutions|Mutter heisst/);
});

test('a solved lesson shows all blocks; its choices keep their mixed order', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved: [1, 3] } }]);
  const view = await w.mediator.send(GetLessonQuery, { kidId: KID, lessonId: 'ls-1' });
  const again = await w.mediator.send(GetLessonQuery, { kidId: KID, lessonId: 'ls-1' });
  assert.equal(view.blocks.length, 4);
  assert.equal(view.open, null);
  const choices = (v: typeof view) => v.blocks.flatMap((b) => (b.type === 'question' && b.choices) || []);
  assert.deepEqual(choices(view), choices(again));
  assert.deepEqual([...choices(view)].sort(), ['la mère', 'le frère', 'le père']);
});

test('a withdrawn lesson is not shown', async () => {
  const w = lessonWorld();
  w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'withdrawn', progress: { solved: [] } }]);
  await assert.rejects(
    w.mediator.send(GetLessonQuery, { kidId: KID, lessonId: 'ls-1' }),
    /Diese Lektion gibt es nicht/,
  );
});

test('a picture that cannot be drawn is left out, the lesson still opens, and the gap is logged', async () => {
  const w = lessonWorld();
  const [text, ...rest] = newLesson('ls-1').blocks;
  const picture = {
    type: 'picture',
    template: { id: 'rt-gone' },
    values: {},
    caption: 'Bild',
    source: LESSON_SOURCE,
  } as unknown as (typeof rest)[number];
  w.lessons.files.set(KID, [
    { ...newLesson('ls-1', { blocks: [text, picture, ...rest] }), status: 'ready', progress: { solved: [] } },
  ]);
  const view = await w.mediator.send(GetLessonQuery, { kidId: KID, lessonId: 'ls-1' });
  assert.deepEqual(
    view.blocks.map((b) => b.type),
    ['text', 'question'],
  );
  assert.ok(w.logger.at('warn').some((e) => e.event === 'lesson.pictureUnreadable' && e.fields?.count === 1));
});
