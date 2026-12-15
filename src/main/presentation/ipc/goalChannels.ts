import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddAppointmentCommand } from '../../application/goals/commands/AddAppointment.ts';
import { AddGoalCommand } from '../../application/goals/commands/AddGoal.ts';
import { DeleteAppointmentCommand } from '../../application/goals/commands/DeleteAppointment.ts';
import { RemoveGoalCommand } from '../../application/goals/commands/RemoveGoal.ts';
import { UpdateGoalCommand } from '../../application/goals/commands/UpdateGoal.ts';
import { UpdatePlanStepCommand } from '../../application/goals/commands/UpdatePlanStep.ts';
import { GetGoalReadinessQuery } from '../../application/goals/queries/GetGoalReadiness.ts';
import { GetPlanViewQuery } from '../../application/goals/queries/GetPlanView.ts';
import { fields, id, type Register, sendFromWindow } from './channels.ts';

export function registerGoalChannels(register: Register, mediator: Mediator): void {
  register('goals:add', (kidId, goal) => sendFromWindow(mediator, AddGoalCommand, { ...fields(goal), kidId }));
  register('goals:update', (kidId, goalId, change) =>
    sendFromWindow(mediator, UpdateGoalCommand, { ...fields(change), kidId, goalId }),
  );
  register('goals:drop', (kidId, goalId) => sendFromWindow(mediator, RemoveGoalCommand, { kidId, goalId }));
  register('goals:updateStep', (kidId, stepId, change) => {
    // Why: the window never sends a step's result; that is the app's.
    const { status, date, medium } = fields(change);
    return sendFromWindow(mediator, UpdatePlanStepCommand, { kidId, stepId, status, date, medium });
  });
  register('plan:view', (kidId) => mediator.send(GetPlanViewQuery, { kidId: id(kidId) }));
  register('plan:readiness', (kidId) => mediator.send(GetGoalReadinessQuery, { kidId: id(kidId) }));
  register('goals:addAppointment', (kidId, appointment) =>
    mediator.send(AddAppointmentCommand, { ...fields(appointment), kidId: id(kidId) }),
  );
  register('goals:deleteAppointment', (kidId, appointmentId) =>
    mediator.send(DeleteAppointmentCommand, { kidId: id(kidId), appointmentId }),
  );
}
