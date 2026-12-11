import { z } from 'zod';

import { clampStepMinutes, STEP_MINUTES } from '../../../domain/goals/stepMinutes.ts';
import { type AppointmentProps, DATE } from '../../../domain/goals/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, kidIssue, text } from '../../schemas.ts';
import { addGoal } from '../addGoal.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { homeworkStep } from '../planRules.ts';

const HOMEWORK_TITLE = 'Hausaufgabe';

const schema = z
  .object({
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
      .transform(clampStepMinutes)
      .meta({ type: 'integer', minimum: STEP_MINUTES.min, maximum: STEP_MINUTES.max }),
  })
  .superRefine((a, ctx) => {
    const examLeavesItToGoal = a.type === 'exam' && !a.date;
    if (!examLeavesItToGoal && !DATE.test(a.date)) kidIssue(ctx, 'Dieses Datum gibt es nicht.');
  })
  .transform((a) => (a.type === 'homework' ? { ...a, title: a.title || HOMEWORK_TITLE } : a));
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
        { kidId, title: input.title, subject: input.subject, kind: 'exam', date: input.date },
        [],
      );
      return (await this.deps.goals.load(kidId)).appointment(goal.appointmentId)!;
    }
    const appointment: AppointmentProps = {
      id: this.deps.ids.newId('a'),
      type: 'homework',
      subject: input.subject,
      title: input.title,
      date: input.date,
      minutes: input.minutes,
    };
    (await this.deps.goals.load(kidId)).addHomework(appointment, homeworkStep(appointment));
    return appointment;
  }
}
