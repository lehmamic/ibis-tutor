import { z } from 'zod';

import { addDays, daysBetween, weekStartOf } from '../../../../shared/contracts/dates.ts';
import type { Appointment } from '../../../../shared/views/goals.ts';
import type { NextExamView, PlanDayView, PlanStepView, PlanView } from '../../../../shared/views/plan.ts';
import { daySummary } from '../../../domain/goals/daySummary.ts';
import { goalProgress, isLate, nextExam, stepActions } from '../../../domain/goals/stepRules.ts';
import type { AppointmentProps, GoalProps, PlanStepProps } from '../../../domain/goals/types.ts';
import { type Level, levelFromStars } from '../../../domain/progress/level.ts';
import { isResolved } from '../../../domain/topics/scope.ts';
import type { IProfileRepository } from '../../abstractions/IProfileRepository.ts';
import type { ISettings } from '../../abstractions/ISettings.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';

const WEEK_DAYS = 7;
const CALENDAR_DAYS = 14;
const NEXT_STEPS = 2;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

type Deps = Pick<GoalDeps, 'goals' | 'clock' | 'planSettings'> & {
  profiles: Pick<IProfileRepository, 'read'>;
  settings: Pick<ISettings, 'weekStart'>;
};

export const GetPlanViewQuery = defineQuery<PlanView>()('GetPlanView', schema);

const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);

export class GetPlanViewQueryHandler implements RequestHandler<Input, PlanView> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<PlanView> {
    const [profile, book, settings] = await Promise.all([
      this.deps.profiles.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.planSettings.read(kidId),
    ]);
    const today = this.deps.clock.today();
    const plan = book.steps.map((s) => ({ ...s.state }));
    const steps = plan.map((s) => stepView(s, today));
    const goals = book.goals.map(({ state: g }) => goalView(g, plan, today));
    const appointments = book.appointments.map((a) => ({ ...a }) as Appointment);
    const days = (dates: string[]) => dayViews(steps, goals, appointments, settings.dayLimits, dates);
    const todays = steps.filter((s) => s.date === today && s.status !== 'skipped');
    return {
      steps,
      goals,
      appointments,
      homework: appointments.filter((a) => a.type === 'homework' && a.date >= today).sort(byDate),
      nextExams: nextExams(
        book.goals.map((g) => g.state),
        today,
      ),
      freeSteps: steps.filter((s) => !s.goalId && s.status === 'open'),
      today: {
        date: today,
        steps: todays,
        late: steps.filter((s) => s.late),
        next: steps
          .filter((s) => s.status === 'open' && s.date > today)
          .sort(byDate)
          .slice(0, NEXT_STEPS),
        openMinutes: todays.filter((s) => s.status === 'open').reduce((n, s) => n + s.minutes, 0),
      },
      week: days(datesFrom(today, WEEK_DAYS)),
      calendar: days(datesFrom(weekStartOf(today, this.deps.settings.weekStart()), CALENDAR_DAYS)),
      ...levelOf(levelFromStars(profile.state.stars, profile.state.levelFloor)),
    };
  }
}

const levelOf = ({ level, rest, next }: Level) => ({ level, rest, levelStars: next });

function nextExams(goals: Readonly<GoalProps>[], today: string): Record<string, NextExamView> {
  const exams: Record<string, NextExamView> = {};
  for (const subject of new Set(goals.map((g) => g.subject))) {
    const exam = nextExam(
      goals.filter((g) => g.subject === subject),
      today,
      (g) => g.kind === 'exam',
    );
    if (exam) exams[subject] = { ...exam, inDays: daysBetween(today, exam.date) };
  }
  return exams;
}

const datesFrom = (start: string, count: number) => Array.from({ length: count }, (_, i) => addDays(start, i));

const stepView = (step: PlanStepProps, today: string): PlanStepView => ({
  ...step,
  late: isLate(step, today),
  actions: stepActions(step),
});

const goalView = (goal: Readonly<GoalProps>, plan: PlanStepProps[], today: string) => ({
  ...goal,
  scope: { topicIds: [...goal.scope.topicIds], ...(goal.scope.limit ? { limit: { ...goal.scope.limit } } : {}) },
  limitOpen: !!goal.scope.limit && !isResolved(goal.scope.limit),
  ...(goal.topicLevels ? { topicLevels: { ...goal.topicLevels } } : {}),
  progress: goalProgress(plan, goal.id),
  ...(goal.targetDate ? { inDays: daysBetween(today, goal.targetDate) } : {}),
});

function dayViews(
  steps: PlanStepView[],
  goals: Pick<GoalProps, 'id' | 'kind' | 'status' | 'targetDate'>[],
  appointments: AppointmentProps[],
  limits: Record<string, number>,
  dates: string[],
): PlanDayView[] {
  return daySummary(steps, dates).map((day) => ({
    ...day,
    ...(day.date in limits ? { limit: limits[day.date] } : {}),
    examGoalIds: goals
      .filter((g) => g.status === 'active' && g.kind === 'exam' && g.targetDate === day.date)
      .map((g) => g.id),
    homework: appointments.filter((a) => a.type === 'homework' && a.date === day.date),
  }));
}
