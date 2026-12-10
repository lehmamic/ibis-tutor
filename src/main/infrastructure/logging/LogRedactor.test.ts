import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LogRedactor } from './LogRedactor.ts';

const redactor = () => new LogRedactor({ home: '/Users/anna', data: '/Users/anna/Library/Mobile Documents/ibis' });

test('a kid id becomes a stable pseudonym without the name', () => {
  const r = redactor();
  const pseudonym = r.pseudonym('levin-mx1ymdxz');
  assert.match(pseudonym, /^kid-[0-9a-f]{8}$/);
  assert.equal(r.pseudonym('levin-mx1ymdxz'), pseudonym);
  assert.notEqual(r.pseudonym('mia-mx1ymdxz'), pseudonym);
  assert.equal(r.redact('no profile for levin-mx1ymdxz'), `no profile for ${pseudonym}`);
});

test('a known kid id is replaced even when it does not look like one', () => {
  const r = redactor();
  r.rememberKids(['kim']);
  assert.equal(r.redact('saving kim failed'), `saving ${r.pseudonym('kim')} failed`);
});

test('the kid folder in a path, the data folder and the home folder are hidden', () => {
  const r = redactor();
  assert.equal(
    r.redact("ENOENT: open '/Users/anna/Library/Mobile Documents/ibis/kids/kim/profile.json'"),
    `ENOENT: open '<data>/kids/${r.pseudonym('kim')}/profile.json'`,
  );
  assert.equal(r.redact('/Users/anna/.local/bin/claude'), '~/.local/bin/claude');
});

test('ids of jobs, sheets and goals stay readable', () => {
  const r = redactor();
  assert.equal(r.redact('job-mx1ymdxz-0 and ws-mx1ymdxz-3'), 'job-mx1ymdxz-0 and ws-mx1ymdxz-3');
});

test('tokens and passwords are cut out', () => {
  const r = redactor();
  assert.equal(r.redact('key sk-ant-api03-abcdef_123'), 'key [secret]');
  assert.equal(r.redact('Authorization: Bearer abc.def'), 'Authorization: [secret]');
  assert.equal(r.redact('password=hunter2 next'), 'password=[secret] next');
  assert.equal(r.redact('x ' + 'A'.repeat(60) + ' y'), 'x [secret] y');
});
