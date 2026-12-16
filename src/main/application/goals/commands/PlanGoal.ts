import { z } from 'zod';

import { GOAL_GONE } from '../../../domain/goals/Goal.ts';
import { STEP_MINUTES } from '../../../domain/goals/stepMinutes.ts';
import { type PlanStepProps, STEP_KINDS } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { sameTopic } from '../../../domain/topics/scope.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { boundedList, filledText, kidId, requiredText, strictOneOf, token } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { FOCUS_LENGTH, FOCUS_WORDS, focusWords, validatePlan } from '../planRules.ts';
import { stepTopicOf } from '../stepTopics.ts';

const MAX_STEPS = 30;

export const planGoalArgs = {
  goalId: requiredText(60),
  steps: z
    .array(
      z.object({
        date: requiredText(10),
        minutes: z.number().int().min(STEP_MINUTES.min).max(STEP_MINUTES.max),
        kind: strictOneOf(STEP_KINDS),
        title: requiredText(80),
        focus: boundedList(FOCUS_WORDS, FOCUS_LENGTH),
        topicId: filledText(60),
        lessonId: filledText(40),
      }),
    )
    .max(MAX_STEPS),
};

const schema = z.object({ kidId, token: token.optional(), ...planGoalArgs });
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
    const topicOf = (id: string | undefined): string | undefined => {
      if (id === undefined) return undefined;
      const topicId = stepTopicOf(topics, goal.state, id);
      if (!topicId)
        throw new Error(
          `Unknown topic ${id} for this goal: its topicIds are [${goal.topicIds.join(', ')}]. Use one of them, add the topic with update_goal topicIds first, or leave topicId out for a step over the whole subject.`,
        );
      return topicId;
    };
    const lessons = (await this.deps.lessons.read(kidId)).list();
    // Why dropped and not refused: the step stays useful, the kid opens the lessons of the topic instead.
    const lessonOf = (lessonId: string | undefined, topicId: string | undefined) =>
      lessons.find((l) => l.id === lessonId && l.status === 'ready' && sameTopic(topics, l.topicId, topicId))?.id;
    const fresh: PlanStepProps[] = input.steps.map((s) => {
      const topicId = topicOf(s.topicId);
      const lessonId = s.kind === 'lesson' && topicId ? lessonOf(s.lessonId, topicId) : undefined;
      return {
        id: this.deps.ids.newId('s'),
        goalId,
        subject: goal.subject,
        date: s.date,
        minutes: s.minutes,
        kind: s.kind,
        title: s.title,
        focus: focusWords(s.focus),
        ...(topicId ? { topicId } : {}),
        ...(lessonId ? { lessonId } : {}),
        status: 'open',
      };
    });
    const others = book.steps.filter((s) => s.goalId !== goalId).map((s) => s.state);
    const kept = book.steps.filter((s) => s.goalId === goalId && s.state.status === 'done').map((s) => s.state);
    const errors = validatePlan({
      today,
      ...settings,
      steps: fresh,
      otherSteps: others,
      deadline: goal.kind === 'exam' ? goal.targetDate : undefined,
      kind: goal.kind,
      keptSteps: kept,
    });
    if (errors.length) throw new Error(errors.join(' '));
    book.replacePlan(goalId, fresh, today);
    return fresh;
  }
}
