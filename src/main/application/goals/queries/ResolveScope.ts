import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { ScopeResolution } from '../../../domain/topics/resolveScope.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import { SUBJECT_GONE } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { scopeArgs } from '../scopeArgs.ts';
import { limitChange } from '../scopeArgs.ts';
import { resolveGoalScope } from '../scopeResolution.ts';
import { goalTopics } from '../stepTopics.ts';

export const resolveScopeArgs = { subjectId: requiredText(20), scope: scopeArgs };

const schema = z.object({ kidId, token: token.optional(), ...resolveScopeArgs });
type Input = z.output<typeof schema>;

export type ResolvedScopeView = ScopeResolution & { topics: { id: string; name: string }[]; limitText?: string };

export const ResolveScopeQuery = defineQuery<ResolvedScopeView>()('ResolveScope', schema);

export class ResolveScopeQueryHandler implements RequestHandler<Input, ResolvedScopeView> {
  private readonly deps: Pick<GoalDeps, 'topics' | 'content' | 'materials' | 'jobs' | 'subjects'>;

  constructor(deps: Pick<GoalDeps, 'topics' | 'content' | 'materials' | 'jobs' | 'subjects'>) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, scope }: Input): Promise<ResolvedScopeView> {
    if (!(await this.deps.subjects.exists(kidId, subjectId))) throw new KidError(SUBJECT_GONE);
    const topics = (await this.deps.topics.read(kidId)).list();
    const topicIds = goalTopics(topics, subjectId, scope.topicIds ?? []);
    const limit = scope.limit && limitChange(scope.limit);
    const resolution = await resolveGoalScope(
      this.deps,
      kidId,
      subjectId,
      { topicIds, ...(limit?.text ? { limit } : {}) },
      topics,
    );
    return {
      ...resolution,
      topics: resolution.topicIds.map((id) => ({ id, name: topics.find((t) => t.id === id)?.name ?? id })),
      ...(limit?.text ? { limitText: limit.text } : {}),
    };
  }
}
