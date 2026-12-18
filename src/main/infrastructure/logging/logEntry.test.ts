import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  HIDDEN_CONTENT,
  MAX_CONTENT_LENGTH,
  MAX_FIELD_LENGTH,
  MAX_STACK_LINES,
  recordOfTransport,
  toConsoleText,
  toLogLine,
  toLogRecord,
} from './logEntry.ts';
import { LogRedactor } from './LogRedactor.ts';

const HOME = '/Users/anna';
const KID = 'levin-mx1ymdxz';
const TIME = new Date('2026-12-10T08:00:00.000Z');

const redactor = () => new LogRedactor({ home: HOME, data: `${HOME}/Ibis` }, 'test-key');

test('an entry is one JSON line with time, level, area, event and fields', () => {
  const line = toLogLine(
    toLogRecord(
      {
        time: TIME,
        level: 'info',
        area: 'jobs',
        event: 'job.finished',
        fields: {
          correlationId: 'job-mx1ymdxz-0',
          durationMs: 1234,
          kind: 'material',
          retried: false,
          gone: undefined,
        },
      },
      redactor(),
    ),
  );
  assert.doesNotMatch(line, /\n/);
  assert.deepEqual(JSON.parse(line), {
    t: '2026-12-10T08:00:00.000Z',
    level: 'info',
    area: 'jobs',
    event: 'job.finished',
    fields: { correlationId: 'job-mx1ymdxz-0', durationMs: 1234, kind: 'material', retried: false },
  });
});

test('an error keeps its name, first message line, code and a short stack', () => {
  const error = Object.assign(new Error('first line\nsecond line'), { code: 'ENOENT' });
  error.stack = [
    'Error: first line',
    ...Array.from({ length: 40 }, (_, i) => `    at f${i} (${HOME}/app.js:1:1)`),
  ].join('\n');
  const record = toLogRecord({ time: TIME, level: 'error', area: 'startup', event: 'x', error }, redactor());
  assert.equal(record.error?.name, 'Error');
  assert.equal(record.error?.message, 'first line');
  assert.equal(record.error?.code, 'ENOENT');
  assert.equal(record.error?.stack?.split('\n').length, MAX_STACK_LINES);
  assert.match(record.error!.stack!, /^at f0 \(~\/app\.js:1:1\)/);
});

test('a thrown value that is no Error is still logged', () => {
  const record = toLogRecord(
    { time: TIME, level: 'warn', area: 'claude', event: 'x', error: 'plain text' },
    redactor(),
  );
  assert.deepEqual(record.error, { name: 'Error', message: 'plain text' });
});

test('objects are never written as fields, long strings are cut and event names are keys', () => {
  const record = toLogRecord(
    {
      time: TIME,
      level: 'debug',
      area: 'requests',
      event: 'answer was: 42 + 1',
      fields: { input: { answer: 'secret' } as never, long: 'ab '.repeat(400), nan: Number.NaN },
    },
    redactor(),
  );
  assert.equal(record.event, 'answer_was_42_1');
  assert.equal(record.fields.input, '[object]');
  assert.equal(String(record.fields.long).length, MAX_FIELD_LENGTH + 1);
  assert.equal(record.fields.nan, 'NaN');
});

test('privacy: typical entries carry no child content, no names, no home user and no tokens', () => {
  const r = redactor();
  const answer = 'Der Hund heisst Bello';
  const entries = [
    toLogRecord(
      {
        time: TIME,
        level: 'error',
        area: 'requests',
        event: 'request.failed',
        fields: { request: 'SubmitAnswer', actor: 'kid', durationMs: 3, input: { kidId: KID, text: answer } as never },
        error: new Error(`could not write ${HOME}/Ibis/kids/${KID}/practice.json`),
      },
      r,
    ),
    toLogRecord(
      { time: TIME, level: 'info', area: 'jobs', event: 'job.started', fields: { kid: KID, correlationId: 'job-1' } },
      r,
    ),
    toLogRecord(
      {
        time: TIME,
        level: 'error',
        area: 'renderer',
        event: 'renderer.error',
        error: { name: 'TypeError', message: `profile ${KID} missing`, stack: `    at load (file://${HOME}/x.js:1:1)` },
      },
      r,
    ),
    toLogRecord(
      {
        time: TIME,
        level: 'warn',
        area: 'claude',
        event: 'claude.failed',
        fields: { reason: 'auth failed for token=sk-ant-api03-SECRETSECRET' },
      },
      r,
    ),
  ];
  const lines = entries.map(toLogLine).join('\n') + entries.map(toConsoleText).join('\n');
  for (const forbidden of ['levin', 'Bello', answer, '/Users/anna', 'anna', 'sk-ant', 'SECRETSECRET'])
    assert.doesNotMatch(lines, new RegExp(forbidden), `${forbidden} must not reach the log`);
  assert.match(lines, new RegExp(r.pseudonym(KID)));
  assert.match(lines, /<data>\/kids\/kid-/);
});

test('the console text is short and readable', () => {
  const record = toLogRecord(
    { time: TIME, level: 'warn', area: 'startup', event: 'skills.install.failed', fields: { step: 'copy files' } },
    redactor(),
  );
  assert.equal(toConsoleText(record), '[startup] skills.install.failed step="copy files"');
});

test('a plain notice from electron-log becomes a log record instead of failing', () => {
  const r = redactor();
  const record = recordOfTransport([`cannot write ${HOME}/Library/Logs/main.log`, 3], 'error', r);
  assert.equal(record.level, 'error');
  assert.equal(record.area, 'log');
  assert.equal(record.event, 'electronLog.notice');
  assert.equal(record.fields.text, 'cannot write ~/Library/Logs/main.log 3');
  assert.equal(recordOfTransport(['x'], 'silly', r).level, 'info');
});

test('our own record passes through the transport unchanged', () => {
  const record = toLogRecord({ time: TIME, level: 'info', area: 'jobs', event: 'job.started' }, redactor());
  assert.equal(recordOfTransport([record], 'info', redactor()), record);
});

test('the text of a conversation is written only at debug, redacted and cut, and hidden at every other level', () => {
  const content = `${KID} ` + 'ab '.repeat(MAX_CONTENT_LENGTH);
  const at = (level: 'debug' | 'info' | 'warn' | 'error') =>
    toLogRecord({ time: TIME, level, area: 'claude', event: 'call.sent', fields: { content } }, redactor()).fields
      .content;
  assert.equal(String(at('debug')).length, MAX_CONTENT_LENGTH + 1);
  assert.doesNotMatch(String(at('debug')), /levin/);
  for (const level of ['info', 'warn', 'error'] as const) assert.equal(at(level), HIDDEN_CONTENT);
});
