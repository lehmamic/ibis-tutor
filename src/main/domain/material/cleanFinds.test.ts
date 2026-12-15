import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanFinds, MAX_FINDS, MAX_QUOTES, QUOTE_LENGTH, SUMMARY_LENGTH } from './cleanFinds.ts';

const item = (url: string, over: Record<string, unknown> = {}) => ({
  url,
  title: 'Brüche',
  sender: 'Lehrmittelverlag',
  reason: 'Offizielle Seite',
  useFor: 'Brüche erklären',
  summary: 'Erklärt Brüche.',
  ...over,
});

test('at most three finds, each with every field, and the kid may never open one by default', () => {
  const finds = cleanFinds({ finds: ['a', 'b', 'c', 'd'].map((n) => item(`https://${n}.example.ch/`)) }, []);
  assert.equal(finds.length, MAX_FINDS);
  assert.deepEqual(finds[0], {
    url: 'https://a.example.ch/',
    title: 'Brüche',
    sender: 'Lehrmittelverlag',
    reason: 'Offizielle Seite',
    useFor: 'Brüche erklären',
    summary: 'Erklärt Brüche.',
    quotes: [],
    kidMayOpen: false,
  });
});

test('a find without sender, reason or summary, or with an unsafe address, is left out', () => {
  const answer = {
    finds: [
      item('https://ok.example.ch/', { sender: '' }),
      item('https://ok.example.ch/', { reason: '   ' }),
      item('https://ok.example.ch/', { summary: undefined }),
      item('http://plain.example.ch/'),
      item('javascript:alert(1)'),
      item('https://user:pw@example.ch/'),
      item('https://192.168.1.1/'),
      item('https://localhost/'),
      item('https://example.ch:8443/'),
      'just text',
      null,
    ],
  };
  assert.deepEqual(cleanFinds(answer, []), []);
  assert.deepEqual(cleanFinds({ finds: 'none' }, []), []);
  assert.deepEqual(cleanFinds(null, []), []);
});

test('texts are short: long fields are cut, two short quotes at most, no copy of a page', () => {
  const long = 'x'.repeat(5000);
  const [find] = cleanFinds(
    { finds: [item('https://a.example.ch/', { summary: long, quotes: [long, { text: 'zwei' }, 'drei'], html: long })] },
    [],
  );
  assert.equal(find.summary.length, SUMMARY_LENGTH);
  assert.equal(find.quotes.length, MAX_QUOTES);
  assert.equal(find.quotes[0].length, QUOTE_LENGTH);
  assert.equal(find.quotes[1], 'zwei');
  assert.ok(!('html' in find));
});

test('addresses to avoid and doubles are left out, with tracking and the page part ignored', () => {
  const answer = {
    finds: [
      item('https://old.example.ch/seite#oben'),
      item('https://new.example.ch/a?utm_source=x'),
      item('https://NEW.example.ch/a'),
      item('https://new.example.ch/b?id=2'),
    ],
  };
  assert.deepEqual(
    cleanFinds(answer, ['https://old.example.ch/seite']).map((f) => f.url),
    ['https://new.example.ch/a', 'https://new.example.ch/b?id=2'],
  );
});
