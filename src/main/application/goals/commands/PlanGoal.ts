// PlanGoal.ts – Ibis writes the plan of one goal from today on. Done and skipped steps stay. The plan rules
// (shared/plan.ts) are checked first; their English text goes back to Claude.
import { z } from 'zod';

import { GOAL_GONE } from '../../../domain/goals/Goal.ts';
import type { PlanStepProps, StepKind } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { validatePlan } from '../planRules.ts';
import { stepTopicOf } from '../stepTopics.ts';

const KINDS: StepKind[] = ['practice', 'flashcards', 'worksheet', 'practiceTest', 'review', 'homework'];
const clip = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

const schema = z.object({
  kidId,
  goalId: text(60),
  steps: z.array(
    z.object({
      date: z.unknown(),
      minutes: z.unknown(),
      kind: z.unknown(),
      title: z.unknown(),
      focus: z.array(z.unknown()).optional(),
      topicId: z.unknown().optional(),
    }),
  ),
});
type Input = z.output<typeof schema>;

export const PlanGoalCommand = defineCommand<PlanStepProps[]>()('PlanGoal', schema);

export class PlanGoalCommandHandler implements RequestHandler<Input, PlanStepProps[]> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<PlanStepProps[]> {
    const { kidId, goalId } = input;
    const book = await this.deps.goals.load(kidId);
    const goal = book.goal(goalId);
    if (!goal || !goal.isActive) throw new KidError(GOAL_GONE);
    const today = this.deps.clock.today();
    const settings = await this.deps.planSettings.read(kidId);
    const topics = (await this.deps.topics.load(kidId)).list();
    // A step's topic must be one of the goal's topics (stepTopicOf). Ibis gets both with get_overview.
    const topicOf = (id: unknown): string | undefined => {
      if (id === undefined || id === '') return undefined;
      const topicId = stepTopicOf(topics, goal.state, typeof id === 'string' ? id : undefined);
      if (!topicId)
        throw new Error(
          `Unknown topic ${String(id)} for this goal: its topicIds are [${goal.topicIds.join(', ')}]. Use one of them, add the topic with update_goal topicIds first, or leave topicId out for a step over the whole subject.`,
        );
      return topicId;
    };
    const fresh: PlanStepProps[] = input.steps.map((s) => {
      const topicId = topicOf(s.topicId);
      return {
        id: this.deps.ids.newId('s'),
        goalId,
        subject: goal.subject,
        date: String(s.date),
        minutes: Math.round(Number(s.minutes)),
        kind: KINDS.includes(s.kind as StepKind) ? (s.kind as StepKind) : 'practice',
        title: clip(s.title, 80) || 'Üben',
        focus: (s.focus || [])
          .map((f) => clip(f, 60))
          .filter(Boolean)
          .slice(0, 5),
        ...(topicId ? { topicId } : {}),
        status: 'open',
      };
    });
    const others = book.steps.filter((s) => s.goalId !== goalId).map((s) => s.state);
    const errors = validatePlan({
      today,
      ...settings,
      steps: fresh,
      otherSteps: others,
      deadline: goal.kind === 'exam' ? goal.targetDate : undefined,
    });
    if (errors.length) throw new Error(errors.join(' '));
    book.replacePlan(goalId, fresh, today);
    return fresh;
  }
}
