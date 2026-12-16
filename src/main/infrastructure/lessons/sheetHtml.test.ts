import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ReferenceView } from '../../../shared/views/lessons.ts';
import { glossaryHtml, referenceHtml } from './sheetHtml.ts';

const sheet: ReferenceView = {
  id: 'rf-1',
  subjectId: 'fr',
  subject: 'Französisch',
  topicId: 'tp-a',
  topic: 'Familie',
  title: 'Die <Familie>',
  mainSource: 'dis donc!, S. 72',
  version: 2,
  latest: 2,
  created: '2026-12-16',
  blocks: [
    { type: 'rule', text: 'la <b>mère</b>', source: 'dis donc!' },
    { type: 'example', problem: 'die Mutter', steps: ['weiblich'], result: 'la mère', source: 'dis donc!' },
    { type: 'glossary', term: 'Artikel', definition: 'Begleiter', text: '' },
  ],
};

test('the reference sheet prints on one A4 page, without scripts and with escaped texts', () => {
  const html = referenceHtml(sheet);
  assert.match(html, /@page \{ size: A4/);
  assert.match(html, /class="sheet"/);
  assert.doesNotMatch(html, /overflow: hidden/);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<b>mère<\/b>/);
  assert.match(html, /la &lt;b&gt;mère&lt;\/b&gt;/);
  assert.match(html, /Spickzettel · Französisch · Familie/);
  assert.match(html, /Fassung 2/);
});

test('the glossary prints its terms in the given order and may run over several pages', () => {
  const html = glossaryHtml({
    subjectId: 'fr',
    subject: 'Französisch',
    terms: [
      { term: 'Artikel', definition: 'Begleiter' },
      { term: 'Verb', definition: 'Tunwort' },
    ],
  });
  assert.ok(html.indexOf('Artikel') < html.indexOf('Verb'));
  assert.doesNotMatch(html, /class="sheet"/);
  assert.match(html, /2 Begriffe/);
});
