import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Practice } from '../../domain/practice/Practice.ts';
import { practiceView } from './practiceView.ts';

test('«Nochmals» starts the same practice again, and the end screen carries the summary', () => {
  const again = { stepId: 's-1', wholeSubject: true };
  const p = Practice.withIbis(
    'kim',
    { mode: 'learn', subjectId: 'fr', topicIds: [], startedAt: '2026-12-07T10:00:00.000Z', stepId: 's-1' },
    { again },
  );
  const subject = { id: 'fr', name: 'Französisch', color: '#123456' } as never;
  const view = practiceView(p, subject);
  assert.deepEqual(view.again, again);
  assert.equal(view.subject?.name, 'Französisch');
  assert.equal(view.summary, undefined);
  p.finish();
  assert.equal(practiceView(p, subject, 'Gut geübt.').summary, 'Gut geübt.');
});
