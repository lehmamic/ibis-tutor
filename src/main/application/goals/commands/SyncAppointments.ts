import { z } from 'zod';

import { Goal } from '../../../domain/goals/Goal.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { fallbackSteps, homeworkStep } from '../planRules.ts';
import { scopeNeeds } from '../scopeNeeds.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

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
          scope: { topicIds: [] },
          status: 'active',
          created: this.deps.clock.now(),
        });
        const [settings, needs] = await Promise.all([
          this.deps.planSettings.read(kidId),
          scopeNeeds(this.deps, kidId, goal.state),
        ]);
        const steps = fallbackSteps({
          today,
          ...settings,
          goal: goal.state,
          otherSteps: book.steps.map((s) => s.state),
          needs,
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
