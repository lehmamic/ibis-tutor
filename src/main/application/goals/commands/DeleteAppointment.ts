// DeleteAppointment.ts – The kid deletes an exam or homework: an exam's goal is dropped, and the open steps go away.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const schema = z.object({ kidId, appointmentId: text(60) });
type Input = z.output<typeof schema>;

export const DeleteAppointmentCommand = defineCommand()('DeleteAppointment', schema);

export class DeleteAppointmentCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<void> {
    (await this.deps.goals.load(input.kidId)).deleteAppointment(input.appointmentId);
  }
}
