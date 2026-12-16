import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { currentVersion } from '../../../domain/lessons/ReferenceBook.ts';
import type { ReferenceBlock } from '../../../domain/lessons/types.ts';
import type { ReferencePrompt } from '../../abstractions/IClaudeWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { lessonPlace } from '../lessonPlace.ts';
import { promptSources } from '../promptSources.ts';
import { NO_LESSON_JOB } from './GetLessonPrompt.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetReferencePromptQuery = defineQuery<ReferencePrompt>()('GetReferencePrompt', schema);

// Why the current version and the new lessons: the sheet grows; Claude keeps what is there and adds what is new.
// Why no current version of a withdrawn sheet: its blocks were taken back and must not reach Claude again.
export class GetReferencePromptQueryHandler implements RequestHandler<Input, ReferencePrompt> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<ReferencePrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    if (job?.kind !== 'reference' || !job.reference) throw new KidError(NO_LESSON_JOB);
    const place = await lessonPlace(this.deps, kidId, job.topicId);
    const [sources, glossary, lessons, sheets, profile] = await Promise.all([
      promptSources(this.deps, kidId, place),
      this.deps.glossary.read(kidId),
      this.deps.lessons.read(kidId),
      this.deps.references.read(kidId),
      this.deps.profiles.read(kidId),
    ]);
    const { request, lessonIds } = job.reference;
    const sheet = sheets.ofTopic(place.onTopic);
    const current = sheet?.status === 'ready' ? currentVersion(sheet) : undefined;
    const ready = lessons.list().filter((l) => l.status === 'ready' && l.subject === place.subject.id);
    const { age, grade } = profile.state;
    return {
      subject: place.subject.name,
      topic: place.topic.name,
      math: place.math,
      reason: request.reason,
      ...(request.focus ? { focus: request.focus } : {}),
      objectives: place.topic.objectives ?? [],
      age,
      ...(grade ? { grade } : {}),
      current: current
        ? { version: current.version, title: current.title, mainSource: current.mainSource, blocks: current.blocks }
        : null,
      newLessons: ready
        .filter((l) => lessonIds.includes(l.id))
        .map((l) => ({
          id: l.id,
          title: l.title,
          objective: l.objective,
          blocks: l.blocks.filter((b): b is ReferenceBlock => b.type !== 'question'),
        })),
      sources,
      glossary: glossary.list(place.subject.id).map((t) => t.term),
      lessons: ready.map((l) => ({ id: l.id, title: l.title, objective: l.objective })),
    };
  }
}
