import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { moveMaterial } from '../moveMaterial.ts';
import type { TopicDeps } from '../TopicDeps.ts';
import { topicId } from '../topicId.ts';

const schema = z.object({ kidId, materialId: text(60), topicId });
type Input = z.output<typeof schema>;

export const MoveMaterialCommand = defineCommand()('MoveMaterial', schema, { contentLock: () => true });

type Deps = Pick<TopicDeps, 'topics' | 'goals' | 'content' | 'worksheets' | 'practices' | 'materials' | 'jobs'>;

export class MoveMaterialCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, materialId, topicId }: Input): Promise<void> {
    await moveMaterial(this.deps, await this.deps.topics.load(kidId), materialId, topicId);
  }
}
