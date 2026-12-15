import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FORM_KINDS, FORM_RULES, isFormTag } from './formKinds.ts';

test('every form tag and every strict tag is a form tag, a content tag is not', () => {
  for (const kind of FORM_KINDS) {
    assert.equal(isFormTag(FORM_RULES[kind].formTag), true);
    assert.equal(isFormTag(FORM_RULES[kind].strictTag), true);
  }
  assert.equal(isFormTag('Artikel'), false);
});
