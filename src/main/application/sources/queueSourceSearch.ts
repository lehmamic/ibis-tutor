import { MAX_FINDS } from '../../domain/material/cleanFinds.ts';
import type { JobNews } from '../../domain/material/events.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job, SourceSearch } from '../../domain/material/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { SourceDeps } from './SourceDeps.ts';

export type SearchPlace = { subjectId: string; topicId?: string };

export const SEARCH_OFF = new RuleError(
  'Die Eltern haben die Suche im Internet ausgeschaltet.',
  'The parents turned the web search off. Do not ask again; report the gap with note_gap so the parents can bring material.',
);

const samePlace = (job: Job, subjectId: string, topicId: string | undefined) =>
  job.subjectId === subjectId && (job.topicId ?? '') === (topicId ?? '');

async function knownPlace(deps: SourceDeps, kidId: string, place: SearchPlace) {
  const subject = (await deps.subjects.read(kidId)).byId(place.subjectId);
  if (!subject)
    throw new RuleError(
      'Dieses Fach gibt es nicht.',
      `Unknown subject: ${place.subjectId}. Use a subject id from the overview.`,
    );
  if (!place.topicId) return { subject };
  const topic = (await deps.topics.read(kidId)).canonical(place.topicId);
  if (!topic || topic.subject !== subject.id)
    throw new RuleError(
      'Dieses Thema gibt es in diesem Fach nicht.',
      `Unknown topic ${place.topicId} in subject ${subject.id}.`,
    );
  return { subject, topic };
}

// Why these limits: a search costs time and money, and the parents should not get more finds than they can check.
async function checkQuiet(deps: SourceDeps, kidId: string, subjectId: string, topicId: string | undefined) {
  const jobs = (await deps.jobs.readAll(kidId)).filter((j) => samePlace(j, subjectId, topicId));
  if (jobs.some((j) => j.kind === 'source-search' && j.status === 'running'))
    throw new RuleError(
      'Ibis sucht dazu schon Quellen.',
      'A search for this subject and topic is still running. Wait until you hear that sources were found.',
    );
  if (jobs.filter((j) => j.kind === 'source' && j.status === 'waiting').length >= MAX_FINDS)
    throw new RuleError(
      'Zu diesem Thema warten schon Quellen auf die Eltern.',
      'Finds for this topic still wait for the parents. Wait for their decision before you search again.',
    );
}

export async function queueSourceSearch(
  deps: SourceDeps,
  kidId: string,
  place: SearchPlace,
  search: SourceSearch,
  news: JobNews,
): Promise<Job> {
  if (!deps.settings.sourceSearch()) throw SEARCH_OFF;
  const { subject, topic } = await knownPlace(deps, kidId, place);
  await checkQuiet(deps, kidId, subject.id, topic?.id);
  const job = MaterialJob.queue<Job>(
    kidId,
    {
      id: deps.jobs.nextId(),
      kind: 'source-search',
      file: '',
      subjectId: subject.id,
      subject: subject.name,
      ...(topic ? { topicId: topic.id } : {}),
      title: search.url ? 'Vorgeschlagene Seite prüfen' : `Quellen suchen: ${topic?.name ?? subject.name}`,
      status: 'running',
      created: deps.clock.now(),
      search,
    },
    news,
  );
  deps.jobs.add(job);
  return job.state;
}
