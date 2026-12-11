import assert from 'node:assert/strict';
import { test } from 'node:test';

import { scopeText } from './scopeText.ts';

const topics = [{ id: 'tp-a', name: 'Unité 5' }];
const goals = [{ id: 'g-1', title: 'Voci-Test', scope: { topicIds: ['tp-a'], limit: { text: 'nur Voci S. 72–73' } } }];

test("the scope text names the goal, the topics and the limit in the kid's words", () => {
  const limit = { kinds: ['words' as const], materialIds: ['m-72'] };
  assert.equal(
    scopeText(topics, goals, { goalId: 'g-1', topicIds: ['tp-a'], limit }),
    'goal "Voci-Test", topics "Unité 5", limit "nur Voci S. 72–73": only words material m-72',
  );
  assert.equal(
    scopeText(topics, goals, { topicIds: ['tp-a'], limit, limitOf: 'g-1' }),
    'topics "Unité 5", limit "nur Voci S. 72–73": only words material m-72',
  );
  assert.equal(scopeText(topics, goals, { topicIds: [] }), '');
});
