import assert from 'node:assert/strict';
import { test } from 'node:test';

import { RuleError } from '../RuleError.ts';
import { checkLimit, limitFits, resolveScope, type ScopeFacts } from './resolveScope.ts';

const facts = (limit?: ScopeFacts['scope']['limit'], topicIds = ['tp-u2']): ScopeFacts => ({
  topics: [
    { id: 'tp-u2', subject: 'fr' },
    { id: 'tp-u1', subject: 'fr' },
  ],
  subject: 'fr',
  scope: { topicIds, ...(limit ? { limit } : {}) },
  materials: [
    { materialId: 'm-72', subject: 'fr', title: 'Vocabulaire S. 72/73' },
    { materialId: 'm-80', subject: 'fr', title: 'Grammaire S. 80' },
    { materialId: 'm-10', subject: 'fr', title: 'Unité 1' },
    { materialId: 'm-ma', subject: 'ma', title: 'Brüche' },
  ],
  words: [
    { subject: 'fr', topicId: 'tp-u2', materialId: 'm-72', topic: 'Famille' },
    { subject: 'fr', topicId: 'tp-u2', materialId: 'm-72', topic: 'Famille' },
    { subject: 'fr', topicId: 'tp-u1', materialId: 'm-10', topic: 'Couleurs' },
  ],
  tasks: [
    { subject: 'fr', topicId: 'tp-u2', materialId: 'm-80', topic: 'Verbes' },
    { subject: 'fr', topicId: 'tp-u2', materialId: 'm-72', topic: 'Famille', wordId: 'w' },
  ],
});

test('without a limit the scope holds the topics; candidates list materials and tags of the topics with counts', () => {
  const r = resolveScope(facts());
  assert.deepEqual([r.words, r.tasks, r.resolved], [2, 2, false]);
  assert.deepEqual(r.candidates.materials, [
    { materialId: 'm-72', title: 'Vocabulaire S. 72/73', words: 2, tasks: 1 },
    { materialId: 'm-80', title: 'Grammaire S. 80', words: 0, tasks: 1 },
  ]);
  assert.deepEqual(r.candidates.tags, [
    { tag: 'Famille', words: 2, tasks: 1 },
    { tag: 'Verbes', words: 0, tasks: 1 },
  ]);
  assert.equal(limitFits(r), true);
});

test('«nur Voci S. 72–73»: only the words of that material, said with its title', () => {
  const r = resolveScope(facts({ text: 'nur Voci S. 72–73', kinds: ['words'], materialIds: ['m-72'] }));
  assert.deepEqual([r.words, r.tasks, r.resolved], [2, 1, true]);
  assert.deepEqual(r.materials, [{ materialId: 'm-72', title: 'Vocabulaire S. 72/73', words: 2, tasks: 1 }]);
  assert.doesNotThrow(() => checkLimit(r));
});

test('a part that matches nothing in the topics is a gap, never widened, and cannot be saved', () => {
  const r = resolveScope(facts({ text: 'S. 72 und Farben', materialIds: ['m-72', 'm-10'], tags: ['Couleurs'] }));
  assert.deepEqual(r.gaps, { materialIds: ['m-72', 'm-10'], tags: ['Couleurs'], unknownMaterialIds: [], empty: true });
  assert.throws(
    () => checkLimit(r),
    (e) => e instanceof RuleError && /m-72, m-10, Couleurs/.test(e.message),
  );
});

test('a material or tag that holds nothing under the other filters is a gap, even when the rest holds something', () => {
  const r = resolveScope(facts({ text: 'nur Wörter', kinds: ['words'], materialIds: ['m-72', 'm-80'] }));
  assert.deepEqual([r.words, r.gaps.materialIds, r.gaps.empty], [2, ['m-80'], false]);
  assert.throws(() => checkLimit(r), /m-80/);
  const tagged = resolveScope(facts({ text: 'Verben', materialIds: ['m-72'], tags: ['Famille', 'Verbes'] }));
  assert.deepEqual([tagged.gaps.tags, tagged.gaps.empty], [['Verbes'], false]);
});

test('unknown material and a limit that leaves nothing are refused', () => {
  const unknown = resolveScope(facts({ text: 'Brüche', materialIds: ['m-ma'] }));
  assert.deepEqual(unknown.gaps.unknownMaterialIds, ['m-ma']);
  assert.throws(
    () => checkLimit(unknown),
    (e) => e instanceof RuleError && e.forKid === 'Dieses Material kenne ich nicht.',
  );
  const empty = resolveScope(
    facts({ text: 'nur Aufgaben zu Familie', kinds: ['tasks'], tags: ['famille'] }, ['tp-u1']),
  );
  assert.equal(empty.gaps.empty, true);
  assert.throws(() => checkLimit(empty), RuleError);
});

test('an open limit (only words) resolves nothing and blocks nothing', () => {
  const r = resolveScope(facts({ text: 'nur Voci' }));
  assert.deepEqual([r.resolved, r.words, r.tasks, r.gaps.empty], [false, 2, 2, false]);
  assert.doesNotThrow(() => checkLimit(r));
});
