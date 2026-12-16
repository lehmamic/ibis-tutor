import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ISSUE_PAGE, issueUrl, SCREENSHOT_IN_CLIPBOARD, TEXT_IN_CLIPBOARD } from './issueUrl.ts';
import type { FeedbackText, TechDetail } from './types.ts';

const bug: FeedbackText = {
  kind: 'bug',
  title: 'Knopf «Weiter» fehlt',
  description: 'Nach der Aufgabe gibt es keinen Knopf.',
  steps: 'Üben geöffnet',
  actual: 'Nichts',
  expected: 'Weiter',
};
const details: TechDetail[] = [
  { key: 'app', value: '1.0.0' },
  { key: 'os', value: '15.2' },
  { key: 'page', value: 'practice' },
];
const params = (url: string) => new URL(url).searchParams;
const logOf = (n: number) =>
  Array.from({ length: n }, (_, i) => `08:00:${String(i).padStart(2, '0')} warn [x] line${i}`).join('\n');

test('a short bug report fits the url with its template, every field and the log as a details block', () => {
  const issue = issueUrl({ text: bug, details, log: 'a\nb' });
  assert.equal(issue.overflow, 'none');
  assert.ok(issue.url.startsWith(ISSUE_PAGE + '?template=feedback-bug.yml&'));
  const p = params(issue.url);
  assert.equal(p.get('title'), 'Knopf «Weiter» fehlt');
  assert.equal(p.get('steps'), 'Üben geöffnet');
  assert.equal(p.get('details'), '- App version: 1.0.0\n- macOS: 15.2\n- App page: practice');
  assert.match(
    p.get('log')!,
    /^<details><summary>Log excerpt \(2 lines\)<\/summary>\n\n```text\na\nb\n```\n<\/details>$/,
  );
  assert.doesNotMatch(issue.url, /\+/);
});

test('an idea uses its own template and leaves out the bug fields', () => {
  const issue = issueUrl({ text: { ...bug, kind: 'idea' }, details: [], log: '' });
  const p = params(issue.url);
  assert.equal(p.get('template'), 'feedback-idea.yml');
  assert.equal(p.get('steps'), null);
  assert.equal(p.get('log'), null);
  assert.equal(
    params(issueUrl({ text: { ...bug, kind: 'question' }, details: [], log: '' }).url).get('template'),
    'feedback.yml',
  );
});

test('signs like # & and umlauts are encoded, and the encoded length counts', () => {
  const text = { ...bug, description: '#1 & ä?' };
  assert.equal(params(issueUrl({ text, details: [], log: '' }).url).get('description'), '#1 & ä?');
  const umlauts = { ...bug, description: 'ä'.repeat(1000) };
  assert.equal(issueUrl({ text: umlauts, details, log: logOf(50), limit: 7000 }).overflow, 'attachmentsShortened');
});

test('a long log is cut from its oldest lines first, the details stay', () => {
  const issue = issueUrl({ text: bug, details, log: logOf(200), limit: 3000 });
  assert.equal(issue.overflow, 'attachmentsShortened');
  assert.ok(issue.url.length <= 3000);
  const log = params(issue.url).get('log')!;
  assert.match(log, /line199/);
  assert.doesNotMatch(log, /line0\n/);
  assert.match(log, /last \d+ of 200 lines/);
  assert.ok(params(issue.url).get('details'));
  assert.match(issue.fullText, /line0\n/);
});

test('when the log is gone, the details are dropped from the end; title and description are never cut', () => {
  const text = { ...bug, description: 'x'.repeat(900) };
  const base = issueUrl({ text, details: [], log: '' }).url.length;
  const issue = issueUrl({ text, details, log: logOf(20), limit: base + 40 });
  assert.equal(issue.overflow, 'attachmentsShortened');
  const p = params(issue.url);
  assert.equal(p.get('log'), null);
  assert.equal(p.get('description'), 'x'.repeat(900));
  assert.equal(p.get('details'), '- App version: 1.0.0');
});

test('a description too long for any url goes to the clipboard text and the url only says so', () => {
  const text = { ...bug, description: 'y'.repeat(9000) };
  const issue = issueUrl({ text, details, log: 'a' });
  assert.equal(issue.overflow, 'textTooLong');
  assert.equal(params(issue.url).get('description'), TEXT_IN_CLIPBOARD);
  assert.equal(params(issue.url).get('title'), bug.title);
  assert.match(issue.fullText, /^# Knopf «Weiter» fehlt\n\n### Description\n\ny{9000}/);
  assert.match(issue.fullText, /### Technical details\n\n- App version: 1.0.0/);
});

test('backticks in the log cannot close its code block', () => {
  const log = params(issueUrl({ text: bug, details: [], log: 'a ``` b' }).url).get('log')!;
  assert.match(log, /````text\na ``` b\n````/);
});

test('a chosen screenshot gets its field with the paste hint, without a screenshot the field stays empty', () => {
  for (const kind of ['bug', 'idea', 'question'] as const) {
    const text = { ...bug, kind };
    assert.equal(
      params(issueUrl({ text, details, log: 'a', screenshot: true }).url).get('screenshot'),
      SCREENSHOT_IN_CLIPBOARD,
    );
    assert.equal(params(issueUrl({ text, details, log: 'a' }).url).get('screenshot'), null);
  }
});

test('the screenshot hint is never cut, and the copied full text leaves it out', () => {
  const text = { ...bug, description: 'x'.repeat(900) };
  const base = issueUrl({ text, details: [], log: '', screenshot: true }).url.length;
  const issue = issueUrl({ text, details, log: logOf(20), screenshot: true, limit: base + 40 });
  assert.equal(issue.overflow, 'attachmentsShortened');
  const p = params(issue.url);
  assert.equal(p.get('log'), null);
  assert.equal(p.get('screenshot'), SCREENSHOT_IN_CLIPBOARD);
  assert.doesNotMatch(issue.fullText, /Screenshot|Bildschirmfoto/);
});

test('when the whole text goes to the clipboard, the url has no screenshot hint', () => {
  const text = { ...bug, description: 'y'.repeat(9000) };
  const issue = issueUrl({ text, details, log: 'a', screenshot: true });
  assert.equal(issue.overflow, 'textTooLong');
  assert.equal(params(issue.url).get('screenshot'), null);
  assert.equal(params(issue.url).get('description'), TEXT_IN_CLIPBOARD);
});

const at = (i: number) =>
  `2026-12-16T08:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}.000Z`;

test('a long log drops other lines before warnings and errors, and keeps the log order', () => {
  const log = [
    `${at(0)} ERROR [feedback] chosen.error`,
    ...Array.from({ length: 199 }, (_, i) => `${at(i + 1)} INFO [x] noise${i + 1} ${'n'.repeat(20)}`),
    `${at(200)} WARN [x] late.warning`,
  ].join('\n');
  const issue = issueUrl({ text: bug, details, log, limit: 3000 });
  assert.equal(issue.overflow, 'attachmentsShortened');
  assert.ok(issue.url.length <= 3000);
  const block = params(issue.url).get('log')!;
  assert.match(block, /chosen\.error/);
  assert.match(block, /noise199 /);
  assert.doesNotMatch(block, /noise1 /);
  assert.match(block, /Log excerpt \(\d+ of 201 lines/);
  assert.doesNotMatch(block, /last \d+ of/);
  const order = ['chosen.error', 'noise199 ', 'late.warning'].map((s) => block.indexOf(s));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
});

test('when only warnings and errors are left and still too long, the oldest of them go first', () => {
  const log = Array.from({ length: 120 }, (_, i) => `${at(i)} ${i % 2 ? 'WARN' : 'ERROR'} [x] problem${i}`).join('\n');
  const issue = issueUrl({ text: bug, details, log: `${at(200)} INFO [x] noise\n${log}`, limit: 3000 });
  const block = params(issue.url).get('log')!;
  assert.doesNotMatch(block, /noise/);
  assert.match(block, /problem119/);
  assert.doesNotMatch(block, /problem0\n/);
});

test('a text that fits only without the screenshot hint keeps the text instead of going to the clipboard', () => {
  const text = { ...bug, description: 'x'.repeat(900) };
  const base = issueUrl({ text, details: [], log: '' }).url.length;
  const issue = issueUrl({ text, details, log: logOf(20), screenshot: true, limit: base + 10 });
  assert.equal(issue.overflow, 'attachmentsShortened');
  const p = params(issue.url);
  assert.equal(p.get('description'), 'x'.repeat(900));
  assert.equal(p.get('screenshot'), null);
  assert.equal(p.get('log'), null);
});
