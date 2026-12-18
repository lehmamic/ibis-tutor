import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { ofLanguage } from '../../../domain/languages/languageTag.ts';
import { resultLanguages } from '../../../domain/languages/resultLanguages.ts';
import type { LanguageProfile } from '../../../domain/languages/types.ts';
import { MATERIAL_GONE } from '../../../domain/material/MaterialEntry.ts';
import type { MaterialEntry as MaterialView } from '../../../domain/material/types.ts';
import { subjectStillUsed } from '../../../domain/subjects/subjectUse.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { SUBJECT_PALETTE } from '../../subjects/palette.ts';
import { leaveTopic } from '../../topics/leaveTopic.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialChange } from '../materialSchemas.ts';

const schema = z.object({ kidId, materialId: text(60), change: materialChange });
type Input = z.output<typeof schema>;

export const CorrectMaterialCommand = defineCommand<MaterialView>()('CorrectMaterial', schema, {
  contentLock: () => true,
});

export class CorrectMaterialCommandHandler implements RequestHandler<Input, MaterialView> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<MaterialView> {
    const { kidId } = input;
    const entry = await this.deps.materials.load(kidId, input.materialId);
    if (!entry) throw new KidError(MATERIAL_GONE);
    const [subjects, topics, goals] = await Promise.all([
      this.deps.subjects.load(kidId),
      this.deps.topics.load(kidId),
      this.deps.goals.load(kidId),
    ]);
    const fresh = () => ({ id: this.deps.ids.newId('tp'), created: this.deps.clock.now() });
    const by = this.deps.actor.parentsPresent() ? 'parents' : 'kid';
    const done = entry.correct(input.change, { by, subjects, topics, goals, palette: SUBJECT_PALETTE, fresh });
    await this.deps.jobs.save(entry.job!);
    const job = entry.job!.state;

    const content = await this.deps.content.load(kidId);
    if (done.approved && (done.moving || done.moveTo || done.tag !== undefined))
      content.moveMaterial(
        input.materialId,
        { subjectId: job.subjectId, ...(job.topicId ? { topicId: job.topicId } : {}) },
        done.tag,
      );
    if (done.approved && done.moving) {
      const ofMaterial = (x: { materialId?: string }) => x.materialId === input.materialId;
      const moved = { words: content.words.filter(ofMaterial), tasks: content.tasks.filter(ofMaterial) };
      const known = subjects.byId(done.before)?.languages ?? [];
      subjects.learnLanguages(job.subjectId, movedLanguages(moved, known, job.result?.languages ?? []));
      const jobs = (await this.deps.jobs.loadAll(kidId)).map((j) => j.state);
      const left = subjects.materialLeft(done.before, job.subjectId);
      if (
        left &&
        !goals.usesSubject(left.id) &&
        !topics.keepsSubject(left.id) &&
        !content.usesSubject(left.id) &&
        !subjectStillUsed(await this.deps.sessions.subjectsWithSessions(kidId), jobs, left.id, job.id)
      ) {
        subjects.remove(left.id);
        topics.dropSubject(left.id);
      }
    }
    if (done.moveTo) {
      topics.reopen(done.moveTo);
      topics.materialMoved(input.materialId, done.moveTo, done.left);
    }
    // Why tell where the material went: goals and steps about the topic it left follow it.
    for (const topicId of new Set([done.left, done.oldTopic])) {
      if (topicId && topicId !== job.topicId)
        await leaveTopic(this.deps, topics, async () => goals, topicId, job.topicId);
    }
    return entry.view();
  }
}

// Why both sources: material approved before the app knew languages names them only at its words and tasks.
// Why the profile of the old subject first: the one of the job is bare when the subject knew the language.
function movedLanguages(
  moved: Parameters<typeof resultLanguages>[0],
  known: readonly LanguageProfile[],
  ofJob: readonly LanguageProfile[],
): LanguageProfile[] {
  const described = [...known, ...ofJob.filter((l) => !ofLanguage(known, l.tag))];
  const named = resultLanguages(moved, described);
  return [...named, ...described.filter((l) => ofLanguage(ofJob, l.tag) && !ofLanguage(named, l.tag))];
}
