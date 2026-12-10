// SyncAppointments.ts – At start (the app): every future exam gets a goal with a first plan by the fixed rule,
// every future homework its step, and exams that are over become finished goals. Safe to run again and again.
import { z } from 'zod';

import { Goal } from '../../../domain/goals/Goal.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { fallbackSteps, homeworkStep } from '../planRules.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

// Returns how many goals and steps were made.
export const SyncAppointmentsCommand = defineCommand<number>()('SyncAppointments', schema);

export class SyncAppointmentsCommandHandler implements RequestHandler<Input, number> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<number> {
    const { kidId } = input;
    const today = this.deps.clock.today();
    const book = await this.deps.goals.load(kidId);
    let made = 0;
    for (const a of book.appointments) {
      if (a.date <= today) continue;
      if (a.type === 'exam' && !book.goals.some((g) => g.appointmentId === a.id)) {
        const goal = Goal.restore({
          id: this.deps.ids.newId('g'),
          title: a.title,
          subject: a.subject,
          kind: 'exam',
          appointmentId: a.id,
          targetDate: a.date,
          topics: [],
          status: 'active',
          created: this.deps.clock.now(),
        });
        const settings = await this.deps.planSettings.read(kidId);
        const steps = fallbackSteps({
          today,
          ...settings,
          goal: goal.state,
          otherSteps: book.steps.map((s) => s.state),
        }).map((s) => ({ ...s, id: this.deps.ids.newId('s') }));
        book.planExam(goal, steps, a);
        made++;
      }
      if (a.type === 'homework' && !book.steps.some((s) => s.id === homeworkStep(a).id)) {
        book.addHomeworkStep(homeworkStep(a));
        made++;
      }
    }
    book.closePastExams(today);
    return made;
  }
}
