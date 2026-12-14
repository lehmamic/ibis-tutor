import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanDiagnosis, LABEL_IDS, labelText } from './mathLabels.ts';

test('every label has a German text, only «other» has none', () => {
  assert.equal(labelText('placeValue'), 'Stellenwert');
  assert.equal(labelText('other'), undefined);
  assert.deepEqual(
    LABEL_IDS.filter((id) => !labelText(id)),
    ['other'],
  );
});

test('a diagnosis needs a known label and a filled step', () => {
  for (const broken of [null, 'x', {}, { label: 'magic', step: 'a' }, { label: 'units', step: '  ' }, { step: 'a' }])
    assert.equal(cleanDiagnosis(broken), null);
  assert.equal(cleanDiagnosis({ label: 'toString', step: 'a' }), null);
});

test('texts are trimmed and cut, an empty correction is left out', () => {
  assert.deepEqual(cleanDiagnosis({ label: 'regrouping', step: ' 7 + 8 = 15 ', correction: '', extra: 1 }), {
    label: 'regrouping',
    step: '7 + 8 = 15',
  });
  const long = cleanDiagnosis({ label: 'other', step: 'a'.repeat(300), correction: 'b'.repeat(300) })!;
  assert.deepEqual([long.step.length, long.correction?.length], [200, 200]);
});
