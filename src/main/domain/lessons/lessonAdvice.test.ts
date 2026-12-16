import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lessonAdvice } from './lessonAdvice.ts';

const lesson = (id: string, focus?: string, finished?: string) => ({
  id,
  ...(focus ? { focus } : {}),
  progress: { solved: [], ...(finished ? { finished } : {}) },
});

test('a new topic with a ready lesson recommends that lesson', () => {
  assert.deepEqual(lessonAdvice({ practised: 0 }, [], [lesson('l1')]), { recommend: 'new', lessonId: 'l1' });
});

test('a practised topic or one without a lesson gets no advice', () => {
  assert.equal(lessonAdvice({ practised: 3 }, [], [lesson('l1')]), null);
  assert.equal(lessonAdvice({ practised: 0 }, [], []), null);
  assert.equal(lessonAdvice({ practised: 0 }, [], [lesson('l1', undefined, '2026-12-01')]), null);
});

test('a block that stays recommends the lesson on it, or asks for one', () => {
  const blocks = [
    { label: 'Übertrag', stuck: false },
    { label: 'Brüche kürzen', stuck: true },
  ];
  assert.deepEqual(lessonAdvice({ practised: 9 }, blocks, [lesson('l2', 'brüche kürzen')]), {
    recommend: 'stuck',
    focus: 'Brüche kürzen',
    lessonId: 'l2',
  });
  assert.deepEqual(lessonAdvice({ practised: 9 }, blocks, []), { recommend: 'stuck', focus: 'Brüche kürzen' });
  assert.equal(lessonAdvice({ practised: 9 }, [{ label: 'Übertrag', stuck: false }], []), null);
});
