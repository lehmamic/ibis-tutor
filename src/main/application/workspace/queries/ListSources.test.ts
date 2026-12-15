import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { find, sourceJob } from '../../../../../test/fakes/sources.ts';
import { addMaterial } from '../../../../../test/fakes/topics.ts';
import type { Job } from '../../../domain/material/types.ts';
import { AnnotateSourceCommand } from '../commands/AnnotateSource.ts';
import { NoteGapCommand } from '../commands/NoteGap.ts';
import { ListSourcesQuery } from './ListSources.ts';

test('sources per topic with their «wofür» line, computed and reported gaps', async () => {
  const w = ibisWorld();
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
  await w.flat(AnnotateSourceCommand, { materialId: 'm-1', purpose: 'Voci' });
  await w.flat(NoteGapCommand, { subjectId: 'fr', text: 'Uhrzeit' });
  const listed = await w.flat(ListSourcesQuery, { subjectId: 'fr' });
  assert.deepEqual(
    listed.topics.map((t) => [t.id, t.sources]),
    [
      ['tp-a', [{ materialId: 'm-1', title: 'm-1', purpose: 'Voci' }]],
      ['tp-b', []],
    ],
  );
  assert.deepEqual(
    listed.gaps.map((g) => [g.text, g.reported]),
    [
      ['tp-b', false],
      ['Uhrzeit', true],
    ],
  );
});

test('a waiting find shows only title and status; an approved one is a source with its summary as data', async () => {
  const w = ibisWorld();
  const web = (id: string, over: Partial<Job>) => {
    const job = sourceJob(id, { subjectId: 'fr', subject: 'Französisch', topicId: 'tp-a', ...over });
    w.content.jobRepository.files.set(id, job);
    w.content.entries.push({ id: job.materialId!, source: 'web', files: [], jobId: id, created: job.created });
  };
  web('job-1', {});
  web('job-2', { status: 'approved', find: find('https://example.ch/u', { title: 'Uhrzeit lesen' }) });
  web('job-3', { status: 'approved', find: find('https://example.ch/z', { title: 'Zahlen', kidMayOpen: true }) });
  const listed = await w.flat(ListSourcesQuery, { subjectId: 'fr' });
  assert.deepEqual(listed.finds, [{ title: 'Quelle zu Brüche', topicId: 'tp-a', status: 'waiting' }]);
  assert.ok(!JSON.stringify(listed.finds).includes('Brüche verstehen'));
  const sources = listed.topics.find((t) => t.id === 'tp-a')!.sources;
  assert.deepEqual(sources, [
    {
      materialId: 'm-job-2',
      title: 'Uhrzeit lesen',
      web: { summary: 'Erklärt Brüche mit Kreisen und Streifen.', sender: 'Lehrmittelverlag' },
    },
    {
      materialId: 'm-job-3',
      title: 'Zahlen',
      web: {
        summary: 'Erklärt Brüche mit Kreisen und Streifen.',
        sender: 'Lehrmittelverlag',
        url: 'https://example.ch/z',
      },
    },
  ]);
  assert.ok(!JSON.stringify(listed).includes('https://example.ch/job-'));
});
