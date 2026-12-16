import { z } from 'zod';

import { nextExam } from '../../../domain/goals/stepRules.ts';
import { KidError } from '../../../domain/KidError.ts';
import type { LessonPrompt } from '../../abstractions/IClaudeWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { JOB_ID } from '../../jobs/jobSchemas.ts';
import { kidId } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { lessonPlace } from '../lessonPlace.ts';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetLessonPromptQuery = defineQuery<LessonPrompt>()('GetLessonPrompt', schema);

export const NO_LESSON_JOB = 'Diesen Auftrag gibt es nicht.';

export class GetLessonPromptQueryHandler implements RequestHandler<Input, LessonPrompt> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<LessonPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    if (job?.kind !== 'lesson' || !job.lesson) throw new KidError(NO_LESSON_JOB);
    const place = await lessonPlace(this.deps, kidId, job.topicId);
    const [files, notes, glossary, book, missions, goals, profile] = await Promise.all([
      this.deps.materials.list(kidId),
      this.deps.sources.read(kidId),
      this.deps.glossary.read(kidId),
      this.deps.lessons.read(kidId),
      this.deps.missions.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.profiles.read(kidId),
    ]);
    const { request } = job.lesson;
    const mission = missions.forSubject(place.subject.id)?.why;
    const exam = nextExam(
      goals.goals.map((g) => g.state).filter((g) => g.subject === place.subject.id),
      this.deps.clock.today(),
    );
    const { age, grade } = profile.state;
    return {
      subject: place.subject.name,
      topic: place.topic.name,
      math: place.math,
      objective: request.objective,
      ...(request.focus ? { focus: request.focus } : {}),
      reason: request.reason,
      objectives: place.topic.objectives ?? [],
      ...(mission ? { mission } : {}),
      ...(exam ? { nextExam: { title: exam.title, date: exam.date } } : {}),
      age,
      ...(grade ? { grade } : {}),
      sources: place.sources.map((s) => {
        const file = files.find((f) => f.id === s.materialId);
        const useFor = notes.purpose(s.materialId);
        return {
          materialId: s.materialId,
          title: s.title,
          ...(useFor ? { useFor } : {}),
          files: file?.files ?? [],
          ...(file?.text ? { text: file.text } : {}),
          ...(s.find ? { web: s.find.summary } : {}),
        };
      }),
      glossary: glossary.list(place.subject.id).map((t) => t.term),
      lessons: book
        .list()
        .filter((l) => l.status === 'ready' && l.subject === place.subject.id)
        .map((l) => ({ id: l.id, title: l.title, objective: l.objective })),
    };
  }
}
