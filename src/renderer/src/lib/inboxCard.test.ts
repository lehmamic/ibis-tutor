import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { BatchFileView, FileState, InboxJob, JobActionsView } from '../../../shared/views/material.ts';
import {
  FILES_SHOWN_OPEN,
  filesStartOpen,
  fileSummary,
  jobStatus,
  jobSummary,
  pinnedFile,
  splitInbox,
} from './inboxCard.ts';

const NO_ACTIONS: JobActionsView = {
  correct: false,
  cancel: false,
  fixFiles: false,
  decide: null,
  retry: false,
  withdrawFailed: false,
  waitsForParents: false,
  openForParents: false,
  attention: false,
  notice: false,
  withdraw: false,
};

const job = (over: Partial<InboxJob> = {}): InboxJob => ({
  id: 'job-1',
  file: '',
  subjectId: 'maths',
  subject: 'Mathe',
  title: 'Brüche',
  status: 'approved',
  created: '2026-12-01T10:00:00.000Z',
  newSubject: '',
  actions: NO_ACTIONS,
  ...over,
});

const file = (state: FileState | undefined, name = 'page.jpeg'): BatchFileView => ({
  file: name,
  state,
  words: 0,
  tasks: 0,
});

const result = (tasks: number, words: number): InboxJob['result'] => ({
  summary: '',
  kind: 'exercises',
  words: Array.from({ length: words }, () => ({ question: 'a', answer: 'b' })),
  tasks: Array.from({ length: tasks }, () => ({}) as NonNullable<InboxJob['result']>['tasks'][number]),
  stumblingBlocks: [],
  goals: [],
});

test('splitting the inbox keeps the order and puts every job in exactly one group', () => {
  const jobs = [
    job({ id: 'a', status: 'running', actions: { ...NO_ACTIONS, attention: true } }),
    job({ id: 'b' }),
    job({ id: 'c', status: 'waiting', actions: { ...NO_ACTIONS, attention: true } }),
    job({ id: 'd', status: 'rejected' }),
  ];
  const { open, settled } = splitInbox(jobs);
  assert.deepEqual(
    open.map((j) => j.id),
    ['a', 'c'],
  );
  assert.deepEqual(
    settled.map((j) => j.id),
    ['b', 'd'],
  );
});

test('the status label differs in adults mode and stays the same otherwise', () => {
  assert.equal(jobStatus(job({ status: 'waiting' }), false).label, 'wartet auf Freigabe');
  assert.equal(jobStatus(job({ status: 'waiting' }), true).label, 'wird übernommen');
  assert.equal(jobStatus(job(), false).label, 'freigegeben');
  assert.equal(jobStatus(job(), true).label, 'bereit zum Üben');
  assert.equal(jobStatus(job({ status: 'failed' }), true).label, 'hat nicht geklappt');
  assert.equal(jobStatus(job({ status: 'running' }), false).tone, 'warn');
});

test('the file summary counts per state and leaves out states nobody has', () => {
  const files = [...Array.from({ length: 15 }, () => file('read')), file('problem')];
  assert.equal(fileSummary(files), '16 Dateien · 15 gelesen · 1 Problem');
  assert.equal(fileSummary([file('read')]), '1 Datei · 1 gelesen');
  assert.equal(fileSummary([file(undefined), file(undefined)]), '2 Dateien');
  assert.equal(fileSummary([file('problem'), file('problem'), file('waiting')]), '3 Dateien · 1 wartend · 2 Probleme');
});

test('the job summary names files, exercises and words, singular and plural', () => {
  assert.equal(jobSummary(job({ result: result(12, 0) }), 16), '16 Dateien · 12 Übungen');
  assert.equal(jobSummary(job({ result: result(1, 1) }), 1), '1 Übung · 1 Wort');
  assert.equal(jobSummary(job(), 0), '');
});

test('a small batch or a batch with a file in work or with a problem shows its files at first', () => {
  const many = Array.from({ length: FILES_SHOWN_OPEN + 1 }, () => file('read'));
  assert.equal(filesStartOpen(many.slice(0, FILES_SHOWN_OPEN)), true);
  assert.equal(filesStartOpen(many), false);
  assert.equal(filesStartOpen([...many, file('reading')]), true);
  assert.equal(filesStartOpen([...many, file('problem')]), true);
});

test('a failed batch pins every file with its fix buttons; an approved batch pins only problem files', () => {
  const files = Array.from({ length: FILES_SHOWN_OPEN + 2 }, (_, i) => file(undefined, `p${i}.jpeg`));
  const failed = job({ status: 'failed', materialId: 'm-1', actions: { ...NO_ACTIONS, fixFiles: true } });
  assert.equal(files.filter((f) => pinnedFile(failed, f)).length, files.length);
  const approved = job({ materialId: 'm-1' });
  const read = [file('read'), file('problem'), file('read')];
  assert.deepEqual(
    read.map((f) => pinnedFile(approved, f)),
    [false, true, false],
  );
});

test('a homework that is read says that Ibis can help, before and after the approval', () => {
  const homework = { reading: { tasks: [{ n: '1', question: '3 + 4 =', reading: 'clear' as const }] } };
  const photo = (over: Partial<InboxJob>) => job({ kind: 'photo-reading', homework, ...over });
  assert.equal(jobStatus(photo({ status: 'waiting' }), false).label, 'Ibis kann dir helfen');
  assert.equal(jobStatus(photo({ status: 'approved' }), true).label, 'Ibis kann dir helfen');
  assert.equal(jobStatus(photo({ status: 'rejected' }), false).label, 'verworfen');
  assert.equal(jobSummary(photo({}), 1), '1 Aufgabe');
});
