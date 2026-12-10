// CorrectMaterial.ts – Subject, topic, tags or goal of material are corrected: by the kid while it waits for approval, by
// the parents always (MaterialEntry.correct). Approved material takes its words and tasks along, the subject it left
// gives up its count (and goes when it was made only for that material and nothing uses it any more), and the topic
// it left may go away (leaveTopic). Ibis hears what the kid changed.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { MATERIAL_GONE } from '../../../domain/material/MaterialEntry.ts';
import type { MaterialEntry as MaterialView } from '../../../domain/material/types.ts';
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

    if (done.approved && (done.moving || done.moveTo || done.tag !== undefined)) {
      await this.deps.material.moveContent(
        kidId,
        input.materialId,
        { subjectId: job.subjectId, ...(job.topicId ? { topicId: job.topicId } : {}) },
        done.tag,
      );
    }
    if (done.approved && done.moving) {
      const blocks = job.result?.stumblingBlocks ?? [];
      const stillGiven = await this.deps.material.stumblingBlocksGiven(kidId, done.before, job.id);
      const left = subjects.materialLeft(done.before, job.subjectId, blocks, stillGiven);
      if (
        left &&
        !goals.usesSubject(left.id) &&
        !topics.keepsSubject(left.id) &&
        !(await this.deps.material.subjectUsed(kidId, left.id, job.id))
      ) {
        subjects.remove(left.id);
        topics.dropSubject(left.id);
      }
    }
    if (done.moveTo) {
      topics.reopen(done.moveTo); // material moved in: current again
      topics.materialMoved(input.materialId, done.moveTo, done.left);
    }
    // the topics it left: one rule for every way (leaveTopic), told where the material went, so goals and steps follow
    for (const topicId of new Set([done.left, done.oldTopic])) {
      if (topicId && topicId !== job.topicId)
        await leaveTopic(this.deps.topicContent, topics, async () => goals, topicId, job.topicId, job.id);
    }
    return entry.view();
  }
}
