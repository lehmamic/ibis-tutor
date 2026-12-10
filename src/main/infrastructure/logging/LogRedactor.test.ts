import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

import { LogRedactor } from './LogRedactor.ts';

const PLACES = { home: '/Users/anna', data: '/Users/anna/Library/Mobile Documents/ibis' };
const redactor = (key = 'install-key') => new LogRedactor(PLACES, key);

test('a kid id becomes a stable pseudonym without the name', () => {
  const r = redactor();
  const pseudonym = r.pseudonym('levin-mx1ymdxz');
  assert.match(pseudonym, /^kid-[0-9a-f]{10}$/);
  assert.equal(r.pseudonym('levin-mx1ymdxz'), pseudonym);
  assert.notEqual(r.pseudonym('mia-mx1ymdxz'), pseudonym);
  assert.equal(r.redact('no profile for levin-mx1ymdxz'), `no profile for ${pseudonym}`);
});

test('the pseudonym depends on the install key, so it cannot be computed back from a name', () => {
  const kid = 'levin-mx1ymdxz';
  assert.equal(redactor('a').pseudonym(kid), redactor('a').pseudonym(kid));
  assert.notEqual(redactor('a').pseudonym(kid), redactor('b').pseudonym(kid));
  const plainHash = createHash('sha256').update(kid).digest('hex');
  assert.ok(!plainHash.startsWith(redactor().pseudonym(kid).slice('kid-'.length)));
});

test('a known kid id is replaced even when it has no digit', () => {
  const r = redactor();
  r.rememberKids(['levin-mxgsiyob']);
  assert.equal(r.redact('saving levin-mxgsiyob failed'), `saving ${r.pseudonym('levin-mxgsiyob')} failed`);
});

test('a kid id first seen as a kid field or in a kid folder is hidden in later text', () => {
  const r = redactor();
  r.pseudonymOfKid('levin-mxgsiyob');
  assert.equal(r.redact('saving levin-mxgsiyob failed'), `saving ${r.pseudonym('levin-mxgsiyob')} failed`);
  r.redact('/x/kids/mia-mxhqtwab/profile.json');
  assert.equal(r.redact('mia-mxhqtwab is gone'), `${r.pseudonym('mia-mxhqtwab')} is gone`);
});

test('short ids are not remembered, so ordinary words stay', () => {
  const r = redactor();
  r.rememberKids(['kim', '']);
  assert.equal(r.redact('saving kim failed'), 'saving kim failed');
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
