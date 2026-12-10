// AddAppointment.ts – The kid enters an exam or homework by hand. An exam becomes a goal with a first plan;
// homework becomes a step on the day before it is due.
import { z } from 'zod';

import { type AppointmentProps, DATE } from '../../../domain/goals/types.ts';
import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { addGoal } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { homeworkStep } from '../planRules.ts';

const schema = z.object({
  kidId,
  type: z
    .unknown()
    .optional()
    .transform((t): AppointmentProps['type'] => (t === 'exam' ? 'exam' : 'homework')),
  subject: text(20),
  title: text(80),
  date: text(10),
  minutes: z
    .unknown()
    .optional()
    .transform((m) => Number(m) || undefined),
});
type Input = z.output<typeof schema>;

export const AddAppointmentCommand = defineCommand<AppointmentProps>()('AddAppointment', schema);

export class AddAppointmentCommandHandler implements RequestHandler<Input, AppointmentProps> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<AppointmentProps> {
    const { kidId } = input;
    if (input.type === 'exam') {
      const { goal } = await addGoal(
        this.deps,
        { kidId, title: input.title, subject: input.subject, kind: 'exam', date: input.date, topics: [], topicIds: [] },
        [],
      );
      return (await this.deps.goals.load(kidId)).appointment(goal.appointmentId)!;
    }
    if (!DATE.test(input.date)) throw new KidError('Dieses Datum gibt es nicht.');
    const appointment: AppointmentProps = {
      id: this.deps.ids.newId('a'),
      type: 'homework',
      subject: input.subject,
      title: input.title || 'Hausaufgabe',
      date: input.date,
      minutes: Math.min(60, Math.max(5, input.minutes || 15)),
    };
    (await this.deps.goals.load(kidId)).addHomework(appointment, homeworkStep(appointment));
    return appointment;
  }
}
