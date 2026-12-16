import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { JobKind } from '../../domain/material/MaterialJob.ts';
import type { IAppMode } from '../abstractions/IAppMode.ts';
import { autoApproves } from './autoApproval.ts';

const modeOf = (adults: boolean): IAppMode => ({
  isAdults: () => adults,
  isAdultProfile: (kidId) => adults && kidId === 'me',
  hiddenFromList: () => false,
  adultProfileId: async () => (adults ? 'me' : ''),
  knownAdultProfile: async () => (adults ? 'me' : null),
});
const setting = (approval: 'review' | 'direct') => ({ lessonApproval: () => approval });
const KINDS: JobKind[] = ['material', 'source', 'representation', 'exercises', 'lesson', 'reference'];

test('in the kids mode only lessons and sheets can skip the parents, and only when they chose «Direkt zeigen»', () => {
  for (const kind of KINDS) assert.equal(autoApproves(modeOf(false), 'kim', kind, setting('review')), false, kind);
  for (const kind of KINDS)
    assert.equal(
      autoApproves(modeOf(false), 'kim', kind, setting('direct')),
      kind === 'lesson' || kind === 'reference',
      kind,
    );
});

test("in the adults mode the adult's own material, finds and lessons are taken over", () => {
  for (const kind of KINDS) assert.equal(autoApproves(modeOf(true), 'me', kind, setting('review')), true, kind);
  assert.equal(autoApproves(modeOf(true), 'kim', 'lesson', setting('direct')), false);
});

test('a worksheet check and a web search are never approved, they never wait', () => {
  for (const kind of ['worksheet-check', 'source-search'] as const) {
    assert.equal(autoApproves(modeOf(true), 'me', kind, setting('direct')), false);
    assert.equal(autoApproves(modeOf(false), 'kim', kind, setting('direct')), false);
  }
});
