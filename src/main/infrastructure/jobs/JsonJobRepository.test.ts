import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Job } from '../../../shared/views/material.ts';

await useTempIbisHome('ibis-job-repository-');
const storage = await import('../persistence/storage.ts');
const { saveJob, PROFILE_GONE } = await import('./JsonJobRepository.ts');

const job = (id: string, over: Partial<Job>): Job => ({
  id,
  file: '',
  subjectId: 'ma',
  subject: 'Mathe',
  title: id,
  status: 'running',
  created: new Date().toISOString(),
  ...over,
});

test('a job saved after its profile was deleted fails and does not bring the folder back', async () => {
  const kid = 'kim-gone';
  await storage.writeKidFile(kid, 'subjects.json', []);
  await saveJob(kid, job('job-1', {}));
  await storage.deleteKid(kid);
  await assert.rejects(saveJob(kid, job('job-1', { status: 'failed' })), new RegExp(PROFILE_GONE));
  assert.ok(!(await storage.listKids()).some((k) => k.id === kid));
  await assert.rejects(import('node:fs/promises').then((fs) => fs.access(storage.kidFolder(kid))));
});
