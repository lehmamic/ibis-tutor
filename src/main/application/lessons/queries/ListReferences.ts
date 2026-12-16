import { z } from 'zod';

import type { ReferenceList, ReferenceListItem } from '../../../../shared/views/lessons.ts';
import { currentVersion } from '../../../domain/lessons/ReferenceBook.ts';
import type { Job } from '../../../domain/material/types.ts';
import { sameTopic } from '../../../domain/topics/scope.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { mockExamRunning } from '../mockExam.ts';

const schema = z.object({ kidId, subjectId: requiredText(20) });
type Input = z.output<typeof schema>;

export const ListReferencesQuery = defineQuery<ReferenceList>()('ListReferences', schema);

const pendingOf = (job: Job | undefined): ReferenceListItem['pending'] =>
  job?.status === 'running' ? 'writing' : job?.status === 'waiting' ? 'waiting' : null;

const forChild = (item: ReferenceListItem): ReferenceListItem[] =>
  item.status === 'ready' || item.pending ? [{ ...item, versions: [], missing: [] }] : [];

// Why per topic of the subject: the subject page lists the sheets, and a topic page shows its own.
// Why the sheet and its open job apart: the ready sheet stays readable while Ibis writes the next version.
// Why the child sees less: withdrawn sheets, older versions and missing notes are for the parents, and no sheet during a mock exam.
export class ListReferencesQueryHandler implements RequestHandler<Input, ReferenceList> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<ReferenceList> {
    const [topics, book, jobs, mockExam] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.references.read(kidId),
      this.deps.jobs.readAll(kidId),
      mockExamRunning(this.deps, kidId),
    ]);
    const all = topics.list();
    const parents = this.deps.actor.parentsPresent();
    if (mockExam && !parents) return { mockExam, items: [] };
    const items = all
      .filter((t) => t.subject === subjectId && !t.mergedInto)
      .flatMap((topic): ReferenceListItem[] => {
        const onTopic = (id: string | undefined) => sameTopic(all, id, topic.id);
        const sheet = book.ofTopic(onTopic);
        const job = jobs.find((j) => j.kind === 'reference' && onTopic(j.topicId) && pendingOf(j));
        const pending = pendingOf(job);
        if (!sheet && !pending) return [];
        const shown = sheet && currentVersion(sheet);
        return [
          {
            topicId: topic.id,
            topic: topic.name,
            status: sheet?.status ?? null,
            pending,
            title: shown?.title ?? job?.title ?? topic.name,
            ...(sheet ? { id: sheet.id } : {}),
            ...(shown ? { version: shown.version } : {}),
            versions: (sheet?.versions ?? []).map((v) => ({
              version: v.version,
              title: v.title,
              created: v.created,
              by: v.by,
            })),
            missing: shown?.missing ?? [],
          },
        ];
      });
    return { mockExam, items: parents ? items : items.flatMap(forChild) };
  }
}
