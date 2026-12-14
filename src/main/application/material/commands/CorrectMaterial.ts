import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { MATERIAL_GONE } from '../../../domain/material/MaterialEntry.ts';
import { resultBlocks } from '../../../domain/material/resultBlocks.ts';
import type { MaterialEntry as MaterialView } from '../../../domain/material/types.ts';
import { stumblingBlocksGiven, subjectStillUsed } from '../../../domain/subjects/subjectUse.ts';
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
      const blocks = resultBlocks(job.result);
      const jobs = (await this.deps.jobs.loadAll(kidId)).map((j) => j.state);
      const stillGiven = stumblingBlocksGiven(jobs, done.before, job.id);
      const left = subjects.materialLeft(done.before, job.subjectId, blocks, stillGiven);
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
