import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { KID, representationWorld } from '../../../../../test/fakes/representationWorld.ts';
import { DrawRepresentationQuery, MAX_DRAW_ROUNDS } from './DrawRepresentation.ts';

const BOX = { x: 0.1, y: 0.4, w: 0.8, h: 0.3 };

function drawing() {
  const w = representationWorld();
  w.actor.actor = 'ibis';
  w.job('job-1', {
    status: 'running',
    run: {
      startedAt: '',
      step: 'reading',
      stepStartedAt: '',
      pages: 1,
      files: [{ file: 'a.jpg', state: 'read' }],
      steps: [],
    },
  });
  const { token } = w.sessions.openJob(KID, 'job-1');
  const draw = (args: Record<string, unknown> = {}) =>
    w.mediator.send(DrawRepresentationQuery, { kidId: KID, token, template: NUMBER_LINE, values: { to: 50 }, ...args });
  return { w, draw };
}

test('a drawing comes back as a picture, with the exercise cut from the photo when asked', async () => {
  const { w, draw } = drawing();
  const plain = await draw();
  assert.equal(plain.images.length, 1);
  assert.equal(plain.images[0].mimeType, 'image/png');
  const compared = await draw({ original: { file: 'a.jpg', box: BOX } });
  assert.equal(compared.images.length, 2);
  assert.match(compared.text, /Round 2 of 3/);
  assert.deepEqual(w.images.cropped, [{ file: 'a.jpg', box: BOX }]);
  await draw({ original: { file: 'material/a.jpg', box: BOX } });
  assert.equal(w.images.cropped[1]?.file, 'a.jpg');
});

test('a template is drawn at most three times in a job', async () => {
  const { draw } = drawing();
  for (let i = 0; i < MAX_DRAW_ROUNDS; i++) await draw();
  await assert.rejects(draw(), /drawn 3 times already/);
});

test('a box over the head of the sheet, a foreign file and bad values are refused', async () => {
  const { draw } = drawing();
  await assert.rejects(draw({ original: { file: 'a.jpg', box: { x: 0, y: 0, w: 1, h: 0.9 } } }));
  await assert.rejects(draw({ original: { file: 'b.jpg', box: BOX } }), /one of the job's files/);
  await assert.rejects(draw({ values: { to: 500 } }), /from 10 to 100/);
});

test('a refused original or bad values use up no round', async () => {
  const { draw } = drawing();
  await assert.rejects(draw({ original: { file: 'b.jpg', box: BOX } }));
  await assert.rejects(draw({ original: { file: 'a.jpg' } }), /box is needed/);
  await assert.rejects(draw({ values: { to: 500 } }));
  for (let i = 0; i < MAX_DRAW_ROUNDS; i++) await draw();
  await assert.rejects(draw(), /drawn 3 times already/);
});

test('a revision compares with the pages of the task, the feedback photo and the stored crop', async () => {
  const w = representationWorld();
  w.addTask({ id: 't-1', original: 'job-0-0.png' });
  w.material.originals.set('job-0-0.png', new Uint8Array([7]));
  w.job('job-2', {
    kind: 'representation',
    status: 'running',
    revision: { taskId: 't-1', photo: '2~heft.jpg', files: ['1~blatt.jpg', '2~heft.jpg'] },
  });
  w.actor.actor = 'ibis';
  const { token } = w.sessions.openJob(KID, 'job-2');
  const draw = (original: { file: string; box?: typeof BOX }) =>
    w.mediator.send(DrawRepresentationQuery, {
      kidId: KID,
      token,
      template: NUMBER_LINE,
      values: { to: 50 },
      original,
    });
  assert.equal((await draw({ file: '1~blatt.jpg', box: BOX })).images.length, 2);
  assert.equal((await draw({ file: '2~heft.jpg', box: BOX })).images.length, 2);
  const stored = await draw({ file: 'originals/job-0-0.png' });
  assert.equal(stored.images[1]!.data, btoa(String.fromCharCode(7)));
  assert.deepEqual(
    w.images.cropped.map((c) => c.file),
    ['1~blatt.jpg', '2~heft.jpg'],
  );
  await assert.rejects(draw({ file: 'a.jpg', box: BOX }), /1~blatt\.jpg, 2~heft\.jpg, originals\/job-0-0\.png/);
});
