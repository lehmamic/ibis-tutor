// UpdatePlanStep.ts – A step is ticked off, skipped, opened again, moved, or gets its result or medium. The kid,
// Ibis or the app (a practice or a checked sheet ticks off its step) can do it.
import { z } from 'zod';

import type { PlanStepProps } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { RuleError } from '../../../domain/RuleError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, oneOf, text } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { validatePlan } from '../planRules.ts';
import { stepTopicOf } from '../stepTopics.ts';

const schema = z.object({
  kidId,
  stepId: text(60),
  status: oneOf(['open', 'done', 'skipped']),
  date: filledText(10),
  result: z
    .object({
      right: z.unknown(),
      total: z.unknown(),
      sessionFile: z.string().optional(),
      worksheetId: z.string().optional(),
    })
    .optional(),
  medium: oneOf(['paper', 'screen']),
});
type Input = z.output<typeof schema>;

export const UpdatePlanStepCommand = defineCommand<PlanStepProps>()('UpdatePlanStep', schema);

const count = (n: unknown) => Math.max(0, Number(n) || 0);

export class UpdatePlanStepCommandHandler implements RequestHandler<Input, PlanStepProps> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<PlanStepProps> {
    const { kidId } = input;
    const book = await this.deps.goals.load(kidId);
    const step = book.step(input.stepId);
    if (!step) throw new KidError('Diesen Schritt gibt es nicht mehr. Lade die Seite neu.');
    const goal = book.goal(step.goalId);
    if (input.date && input.date !== step.date) {
      const errors = validatePlan({
        today: this.deps.clock.today(),
        ...(await this.deps.planSettings.read(kidId)),
        steps: [{ ...step.state, date: input.date }],
        otherSteps: book.steps.filter((s) => s !== step).map((s) => s.state),
        deadline: goal?.kind === 'exam' ? goal.targetDate : undefined,
      });
      // The rules are written for Ibis (shared/plan.ts); the kid gets the short version.
      if (errors.length)
        throw new RuleError(
          'An diesem Tag geht das nicht: Es ist ein freier Tag, du hast keine Zeit oder es ist schon zu viel geplant.',
          errors.join(' '),
        );
    }
    const reopened = input.status === 'open' && !step.isOpen;
    if (reopened && goal) goal.openStep(step.id, input.date ?? step.date);
    const { result } = input;
    step.update(
      {
        date: input.date,
        status: input.status,
        medium: input.medium,
        ...(result
          ? {
              result: {
                right: count(result.right),
                total: count(result.total),
                sessionFile: result.sessionFile,
                worksheetId: result.worksheetId,
              },
            }
          : {}),
      },
      this.deps.clock.now(),
    );
    if (reopened && goal) {
      const topics = (await this.deps.topics.load(kidId)).list();
      step.align(goal.subject, stepTopicOf(topics, goal.state, step.topicId));
    }
    book.finishIfDone(step.goalId);
    return step.state;
  }
}
