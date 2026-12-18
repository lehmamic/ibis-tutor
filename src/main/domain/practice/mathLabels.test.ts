import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanDiagnosis, KID_TEXT_CHARS, kidDiagnosis, LABEL_IDS, labelText } from './mathLabels.ts';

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

test('the kid reads the text of Claude, else a fixed text for the label, and nothing for an unlisted mistake', () => {
  assert.equal(kidDiagnosis({ label: 'units', kidText: 'cm statt m' }), 'cm statt m');
  for (const label of LABEL_IDS) {
    const text = kidDiagnosis({ label });
    assert.equal(!text, label === 'other', label);
    assert.ok((text ?? '').length <= KID_TEXT_CHARS);
  }
  const cut = cleanDiagnosis({ label: 'units', step: 'a', kidText: 'x'.repeat(90) });
  assert.equal(cut?.kidText?.length, KID_TEXT_CHARS);
});
