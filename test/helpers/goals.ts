// goals.ts – The goal use cases as plain functions over the mediator, for the tests that drive the app the way
// its entry points do (each call sends one command or query with its actor).
import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import { AddAppointmentCommand } from '../../src/main/application/goals/commands/AddAppointment.ts';
import { AddGoalCommand } from '../../src/main/application/goals/commands/AddGoal.ts';
import { DeleteAppointmentCommand } from '../../src/main/application/goals/commands/DeleteAppointment.ts';
import { PlanGoalCommand } from '../../src/main/application/goals/commands/PlanGoal.ts';
import { RemoveGoalCommand } from '../../src/main/application/goals/commands/RemoveGoal.ts';
import { SetDayTimesCommand } from '../../src/main/application/goals/commands/SetDayTimes.ts';
import { SetTopicLevelsCommand } from '../../src/main/application/goals/commands/SetTopicLevels.ts';
import { SyncAppointmentsCommand } from '../../src/main/application/goals/commands/SyncAppointments.ts';
import { UpdateGoalCommand } from '../../src/main/application/goals/commands/UpdateGoal.ts';
import { UpdatePlanStepCommand } from '../../src/main/application/goals/commands/UpdatePlanStep.ts';
import { GetPlanQuery, type PlanOverview } from '../../src/main/application/goals/queries/GetPlan.ts';
import { mediatorFor } from '../../src/main/presentation/compositionRoot.ts';
import type { Appointment, Goal, PlanStep } from '../../src/shared/views/goals.ts';

export type NewStep = {
  date: string;
  minutes: number;
  kind: PlanStep['kind'];
  title: string;
  focus?: string[];
  topicId?: string;
};

export const addGoal = (
  kidId: string,
  input: {
    title: string;
    subject: string;
    kind: 'exam' | 'topic';
    date?: string;
    topics?: string[];
    topicIds?: string[];
    newTopics?: string[];
  },
  by: Actor,
): Promise<{ goal: Goal; steps: PlanStep[] }> => mediatorFor(by).send(AddGoalCommand, { ...input, kidId });

export const updateGoal = (
  kidId: string,
  goalId: string,
  change: {
    title?: string;
    date?: string;
    topics?: string[];
    topicIds?: string[];
    newTopics?: string[];
    subject?: string;
  },
  by: Actor,
): Promise<Goal> => mediatorFor(by).send(UpdateGoalCommand, { ...change, kidId, goalId });

export const dropGoal = (kidId: string, goalId: string, by: Actor): Promise<void> =>
  mediatorFor(by).send(RemoveGoalCommand, { kidId, goalId });

// Ibis writes the plan of one goal from today on. Done and skipped steps stay.
export const planGoal = (kidId: string, goalId: string, steps: NewStep[]): Promise<PlanStep[]> =>
  mediatorFor('ibis').send(PlanGoalCommand, { kidId, goalId, steps });

export const updateStep = (
  kidId: string,
  stepId: string,
  change: { status?: PlanStep['status']; date?: string; result?: PlanStep['result']; medium?: 'paper' | 'screen' },
  by: Actor,
): Promise<PlanStep> => mediatorFor(by).send(UpdatePlanStepCommand, { ...change, kidId, stepId });

export const addAppointment = (
  kidId: string,
  input: { type: 'exam' | 'homework'; subject: string; title: string; date: string; minutes?: number },
): Promise<Appointment> => mediatorFor('kid').send(AddAppointmentCommand, { ...input, kidId });

export const deleteAppointment = (kidId: string, appointmentId: string): Promise<void> =>
  mediatorFor('kid').send(DeleteAppointmentCommand, { kidId, appointmentId });

// For Ibis: a short overview (get_overview).
export const goalsOverview = (kidId: string): Promise<PlanOverview> => mediatorFor('app').send(GetPlanQuery, { kidId });

export const setDayTimes = (kidId: string, days: Record<string, unknown>, by: Actor) =>
  mediatorFor(by).send(SetDayTimesCommand, { kidId, days });

export const setTopicLevels = (kidId: string, goalId: string, levels: Record<string, unknown>, by: Actor) =>
  mediatorFor(by).send(SetTopicLevelsCommand, { kidId, goalId, levels });

export const syncAppointments = (kidId: string): Promise<number> =>
  mediatorFor('app').send(SyncAppointmentsCommand, { kidId });
