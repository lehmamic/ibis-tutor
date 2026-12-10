// queueMaterial.ts – New material (files uploaded together, or a text) and its job, saved by the command; Claude reads
// it after the save (JobQueued). Nobody has to choose a subject first: Claude finds subject and topic. Uploaded from
// a subject or topic page, the material keeps that subject and topic: checked here, so a subject or topic that is
// gone is an error the page shows (a merged topic leads to the one that took over).
import type { MaterialContext } from '../../../shared/contracts/inputs.ts';
import { uploadedName } from '../../../shared/contracts/material.ts';
import { KidError } from '../../domain/KidError.ts';
import type { JobNews } from '../../domain/material/events.ts';
import { MaterialEntry } from '../../domain/material/MaterialEntry.ts';
import { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job, MaterialFile } from '../../domain/material/types.ts';
import type { SubjectList } from '../../domain/subjects/SubjectList.ts';
import type { TopicBook } from '../../domain/topics/TopicBook.ts';
import type { MaterialDeps } from './MaterialDeps.ts';

export const SUBJECT_GONE = 'Dieses Fach gibt es nicht mehr. Lade die Seite neu.';
export const EXERCISES_TOPIC_GONE = 'Das Thema gibt es nicht mehr. Lade die Seite neu.';

export type MaterialSource = { source: 'file'; files: string[] } | { source: 'text'; text: string };

export function chosenPlace(subjects: SubjectList, topics: TopicBook, context?: MaterialContext): Partial<Job> {
  if (!context?.subjectId) return {};
  const subject = subjects.byId(context.subjectId);
  if (!subject) throw new KidError(SUBJECT_GONE);
  if (!context.topicId) return { subjectId: subject.id, subject: subject.name, chosen: 'subject' };
  const topic = topics.canonical(context.topicId);
  if (!topic || topic.subject !== subject.id) throw new KidError(EXERCISES_TOPIC_GONE);
  return {
    subjectId: subject.id,
    subject: subject.name,
    topicId: topic.id,
    suggestedTopic: topic.name,
    chosen: 'topic',
  };
}

// The subject and topic of new exercises. Always one topic: exercises without one would land in no chapter.
export function exercisesPlace(subjects: SubjectList, topics: TopicBook, subjectId: string, topicId: string) {
  const subject = subjects.byId(subjectId);
  if (!subject) throw new KidError('Fach nicht gefunden');
  const topic = topics.canonical(topicId);
  if (!topic || topic.subject !== subject.id) throw new KidError(EXERCISES_TOPIC_GONE);
  return { subject, topic };
}

export async function queueMaterial(
  deps: MaterialDeps,
  kidId: string,
  source: MaterialSource,
  news: JobNews,
  context?: MaterialContext,
): Promise<Job> {
  const given = chosenPlace(await deps.subjects.load(kidId), await deps.topics.load(kidId), context);
  const created = deps.clock.now();
  const id = deps.jobs.nextId();
  const files = source.source === 'file' ? source.files : [];
  const text = source.source === 'text' ? source.text : undefined;
  const file: MaterialFile = {
    id: deps.ids.newId('m'),
    source: source.source,
    files,
    ...(text ? { text } : {}),
    jobId: id,
    created,
  };
  const title = text ? text.slice(0, 40) : uploadedName(files[0]) + (files.length > 1 ? ` (+${files.length - 1})` : ''); // until Claude gives it a title
  const job = MaterialJob.queue<Job>(
    kidId,
    {
      id,
      kind: 'material',
      materialId: file.id,
      file: '',
      ...(text ? { text } : {}),
      subjectId: '',
      subject: '',
      ...given,
      title,
      status: 'running',
      created,
    },
    news,
  );
  deps.materials.add(MaterialEntry.upload(kidId, file, job));
  return job.state;
}
