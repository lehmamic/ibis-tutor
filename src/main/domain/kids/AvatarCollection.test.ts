import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AVATARS_FULL as WINDOW_FULL,
  DEFAULT_OWN_AVATAR_NAME as WINDOW_NAME,
  MAX_OWN_AVATARS as WINDOW_MAX,
  OWN_AVATAR_NAME_LENGTH as WINDOW_NAME_LENGTH,
} from '../../../shared/contracts/kids.ts';
import { RuleError } from '../RuleError.ts';
import {
  AVATAR_CHOSEN,
  AvatarCollection,
  AVATARS_FULL,
  DEFAULT_OWN_AVATAR_NAME,
  MAX_OWN_AVATARS,
  OWN_AVATAR_NAME_LENGTH,
} from './AvatarCollection.ts';

const picture = (n: number) => `data:image/svg+xml;charset=utf-8,${n}`;
const fresh = (n: number) => ({ id: 'av-' + n, now: `2026-12-${String(n % 28 || 1).padStart(2, '0')}` });

test('a kept picture comes first, the same picture twice stays one', () => {
  const avatars = AvatarCollection.restore('kim', []);
  avatars.keep({ picture: picture(1), name: 'Fuchs mit Brille', source: 'drawn' }, fresh(1));
  const list = avatars.keep({ picture: picture(2), name: 'Foto', source: 'photo' }, fresh(2));
  assert.deepEqual(
    list.map((a) => [a.id, a.name, a.source]),
    [
      ['av-2', 'Foto', 'photo'],
      ['av-1', 'Fuchs mit Brille', 'drawn'],
    ],
  );
  avatars.keep({ picture: picture(1), name: 'Nochmals', source: 'builder' }, fresh(3));
  assert.equal(avatars.list().length, 2);
  assert.deepEqual(avatars.toFiles().avatars, avatars.list());
});

test('a full collection says so and removes nothing', () => {
  const avatars = AvatarCollection.restore('kim', []);
  for (let n = 1; n <= MAX_OWN_AVATARS; n++)
    avatars.keep({ picture: picture(n), name: 'Bild ' + n, source: 'drawn' }, fresh(n));
  assert.throws(
    () => avatars.keep({ picture: picture(99), name: 'Zu viel', source: 'drawn' }, fresh(99)),
    (e) => e instanceof RuleError && e.forKid === AVATARS_FULL,
  );
  assert.equal(avatars.list().length, MAX_OWN_AVATARS);
  assert.equal(avatars.list().at(-1)!.id, 'av-1', 'the oldest is still there');
});

test('a picture is removed by its id, the profile picture is not', () => {
  const avatars = AvatarCollection.restore('kim', []);
  avatars.keep({ picture: picture(1), name: 'Eins', source: 'drawn' }, fresh(1));
  avatars.keep({ picture: picture(2), name: 'Zwei', source: 'drawn' }, fresh(2));
  assert.throws(
    () => avatars.remove('av-1', picture(1)),
    (e) => e instanceof RuleError && e.forKid === AVATAR_CHOSEN,
  );
  assert.deepEqual(
    avatars.remove('av-1', picture(2)).map((a) => a.id),
    ['av-2'],
  );
  assert.deepEqual(
    avatars.remove('av-unknown', picture(2)).map((a) => a.id),
    ['av-2'],
    'an unknown id changes nothing',
  );
});

test('a broken file reads as an empty collection', () => {
  assert.deepEqual(AvatarCollection.restore('kim', 'broken' as never).list(), []);
});

test('an entry with a broken name or date is left out', () => {
  const broken = [{ id: 'av-1', picture: 'data:image/png;base64,AA', name: {}, source: 'drawn', created: 5 }];
  assert.deepEqual(AvatarCollection.restore('kim', broken as never).list(), []);
});

test('the window knows the same limit, name rules and full notice', () => {
  assert.equal(WINDOW_MAX, MAX_OWN_AVATARS);
  assert.equal(WINDOW_FULL, AVATARS_FULL);
  assert.equal(WINDOW_NAME, DEFAULT_OWN_AVATAR_NAME);
  assert.equal(WINDOW_NAME_LENGTH, OWN_AVATAR_NAME_LENGTH);
});
