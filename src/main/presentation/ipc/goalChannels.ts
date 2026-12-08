// goalChannels.ts – The goals:* channels of the window. Each one only sends its command; checks, locks, saving
// and events happen in the behaviors (ADR-002). The window never sends a step's result: that is the app's.
import type { Mediator } from "../../application/abstractions/Mediator.ts";
import { AddAppointmentCommand } from "../../application/goals/commands/AddAppointment.ts";
import { AddGoalCommand } from "../../application/goals/commands/AddGoal.ts";
import { DeleteAppointmentCommand } from "../../application/goals/commands/DeleteAppointment.ts";
import { RemoveGoalCommand } from "../../application/goals/commands/RemoveGoal.ts";
import { UpdateGoalCommand } from "../../application/goals/commands/UpdateGoal.ts";
import { UpdatePlanStepCommand } from "../../application/goals/commands/UpdatePlanStep.ts";

export type Register = (channel: string, run: (...args: unknown[]) => Promise<unknown>) => void;

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => (value && typeof value === "object" ? (value as Fields) : {});
// The kid id is checked by the command's schema (ValidationBehavior); here it only gets its type.
const id = (value: unknown) => value as string;

export function registerGoalChannels(register: Register, mediator: Mediator): void {
  register("goals:add", (kidId, goal) => mediator.send(AddGoalCommand, { ...fields(goal), kidId: id(kidId) }));
  register("goals:update", (kidId, goalId, change) => mediator.send(UpdateGoalCommand, { ...fields(change), kidId: id(kidId), goalId }));
  register("goals:drop", (kidId, goalId) => mediator.send(RemoveGoalCommand, { kidId: id(kidId), goalId }));
  register("goals:updateStep", (kidId, stepId, change) => {
    const { status, date, medium } = fields(change);
    return mediator.send(UpdatePlanStepCommand, { kidId: id(kidId), stepId, status, date, medium });
  });
  register("goals:addAppointment", (kidId, appointment) => mediator.send(AddAppointmentCommand, { ...fields(appointment), kidId: id(kidId) }));
  register("goals:deleteAppointment", (kidId, appointmentId) => mediator.send(DeleteAppointmentCommand, { kidId: id(kidId), appointmentId }));
}
