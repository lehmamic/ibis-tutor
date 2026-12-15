import type { DomainEvent } from '../DomainEvent.ts';
import { Entity } from '../Entity.ts';
import type { GoalEvent, GoalFacts, NamedTopic } from './events.ts';
import { Goal, type GoalChange } from './Goal.ts';
import { PlanStep } from './PlanStep.ts';
import type { AppointmentProps, GoalProps, PlanStepProps } from './types.ts';

export type GoalFiles = { goals: GoalProps[]; plan: PlanStepProps[]; appointments: AppointmentProps[] };

export type StepTopic = (goal: Readonly<GoalProps>, topicId: string | undefined) => string | undefined;

export const homeworkStepId = (appointmentId: string) => 'hw-' + appointmentId;

const goalExtras = (goal: Goal): Pick<GoalFacts, 'aim' | 'limit'> => ({
  ...(goal.aim ? { aim: goal.aim } : {}),
  ...(goal.limit ? { limit: { text: goal.limit.text, open: goal.limitOpen } } : {}),
});

const goalFacts = (goal: Goal): GoalFacts => ({
  title: goal.title,
  date: goal.targetDate,
  topicIds: [...goal.topicIds],
  ...goalExtras(goal),
});

export class GoalBook extends Entity {
  #goals: Goal[];
  #steps: PlanStep[];
  #appointments: AppointmentProps[];

  private constructor(kidId: string, files: GoalFiles) {
    super(kidId);
    this.#goals = files.goals.map(Goal.restore);
    this.#steps = files.plan.map(PlanStep.restore);
    this.#appointments = files.appointments;
  }

  static restore(kidId: string, files: GoalFiles): GoalBook {
    return new GoalBook(kidId, files);
  }

  get goals(): readonly Goal[] {
    return this.#goals;
  }

  get steps(): readonly PlanStep[] {
    return this.#steps;
  }

  get appointments(): readonly Readonly<AppointmentProps>[] {
    return this.#appointments;
  }

  goal(id: string | undefined): Goal | undefined {
    return id === undefined ? undefined : this.#goals.find((g) => g.id === id);
  }

  step(id: string): PlanStep | undefined {
    return this.#steps.find((s) => s.id === id);
  }

  appointment(id: string | undefined): Readonly<AppointmentProps> | undefined {
    return id === undefined ? undefined : this.#appointments.find((a) => a.id === id);
  }

  examOn(subject: string, date: string): Readonly<AppointmentProps> | undefined {
    return this.#appointments.find((a) => a.type === 'exam' && a.subject === subject && a.date === date);
  }

  addAppointment(appointment: AppointmentProps): void {
    this.#appointments.push(appointment);
  }

  addGoal(goal: Goal, steps: PlanStepProps[], newTopics: NamedTopic[]): void {
    this.#goals.push(goal);
    this.#steps.push(...steps.map(PlanStep.restore));
    const date = goal.targetDate;
    this.#tell({
      type: 'GoalAdded',
      goalId: goal.id,
      title: goal.title,
      ...(date ? { date } : {}),
      newTopics,
      steps: steps.length,
      ...goalExtras(goal),
    });
  }

  changeGoal(goal: Goal, change: GoalChange, newTopics: NamedTopic[], stepTopic: StepTopic): void {
    const before = goalFacts(goal);
    goal.change(change);
    const appointment = this.#appointments.find((a) => a.id === goal.appointmentId);
    if (appointment) {
      appointment.title = goal.title;
      appointment.subject = goal.subject;
      if (goal.targetDate) appointment.date = goal.targetDate;
    }
    const open = this.#steps.filter((s) => s.goalId === goal.id && s.isOpen);
    for (const s of open) s.align(goal.subject, stepTopic(goal.state, s.topicId));
    const deadline = goal.targetDate;
    const late = open.filter((s) => deadline !== undefined && s.date >= deadline);
    this.#steps = this.#steps.filter((s) => !late.includes(s));
    this.#tell({
      type: 'GoalChanged',
      goalId: goal.id,
      before,
      after: goalFacts(goal),
      newTopics,
      removedSteps: late.length,
    });
  }

  removeGoal(goalId: string): void {
    const goal = this.goal(goalId);
    if (!goal || goal.status === 'dropped') return;
    goal.drop();
    this.#steps = this.#steps.filter((s) => !(s.goalId === goalId && s.isOpen));
    const { appointmentId } = goal;
    const shared = this.#goals.some((g) => g.appointmentId === appointmentId && g.status !== 'dropped');
    if (appointmentId && !shared) this.#appointments = this.#appointments.filter((a) => a.id !== appointmentId);
    this.#tell({ type: 'GoalRemoved', goalId, title: goal.title });
  }

  replacePlan(goalId: string, steps: PlanStepProps[], today: string): void {
    const keep = this.#steps.filter((s) => s.goalId !== goalId || !s.isOpen || s.date < today);
    this.#steps = [...keep, ...steps.map(PlanStep.restore)].sort((a, b) => a.date.localeCompare(b.date));
    this.#tell({ type: 'PlanWritten', goalId, title: this.goal(goalId)?.title ?? '', steps: steps.length });
  }

  followTopicMerge(fromId: string, intoId: string): void {
    for (const g of this.#goals) g.followTopicMerge(fromId, intoId);
    for (const s of this.#steps) s.followTopicMerge(fromId, intoId);
  }

  choosesTopic(isHere: (topicId: string | undefined) => boolean): boolean {
    return (
      this.#goals.some((g) => g.isActive && g.topicIds.some(isHere)) ||
      this.#steps.some((s) => s.isOpen && isHere(s.topicId))
    );
  }

  usesSubject(subjectId: string): boolean {
    return (
      this.#goals.some((g) => g.subject === subjectId) ||
      this.#steps.some((s) => s.state.subject === subjectId) ||
      this.#appointments.some((a) => a.subject === subjectId)
    );
  }

  isPrepared(goalId: string | undefined, today: string): boolean {
    const goal = this.goal(goalId);
    if (!goal?.isActive || goal.kind !== 'exam' || !goal.targetDate || today > goal.targetDate) return false;
    const steps = this.#steps.filter((s) => s.goalId === goalId);
    return steps.length > 0 && steps.every((s) => s.status === 'done');
  }

  finishIfDone(goalId: string | undefined): void {
    const goal = this.goal(goalId);
    if (!goal || !goal.isActive || goal.kind !== 'topic') return;
    const steps = this.#steps.filter((s) => s.goalId === goalId);
    if (steps.length && steps.every((s) => !s.isOpen)) goal.finish();
  }

  planExam(goal: Goal, steps: PlanStepProps[], appointment: Readonly<AppointmentProps>): void {
    this.#goals.push(goal);
    this.#steps.push(...steps.map(PlanStep.restore));
    this.#tell({ type: 'ExamPlannedByRule', goalId: goal.id, title: appointment.title, date: appointment.date });
  }

  // Why no event: the kid entered the homework itself.
  addHomeworkStep(step: PlanStepProps): void {
    this.#steps.push(PlanStep.restore(step));
  }

  closePastExams(today: string): number {
    const past = this.#goals.filter(
      (g) => g.isActive && g.kind === 'exam' && g.targetDate !== undefined && g.targetDate < today,
    );
    for (const g of past) g.finish();
    return past.length;
  }

  addHomework(appointment: AppointmentProps, step: PlanStepProps): void {
    this.#appointments.push(appointment);
    this.#steps.push(PlanStep.restore(step));
    this.#tell({
      type: 'HomeworkAdded',
      appointmentId: appointment.id,
      title: appointment.title,
      date: appointment.date,
    });
  }

  deleteAppointment(appointmentId: string): void {
    const appointment = this.appointment(appointmentId);
    if (!appointment) return;
    this.#appointments = this.#appointments.filter((a) => a.id !== appointmentId);
    const goalIds = this.#goals.filter((g) => g.appointmentId === appointmentId).map((g) => g.id);
    for (const g of this.#goals) if (goalIds.includes(g.id)) g.drop();
    const gone = (s: PlanStep) =>
      s.isOpen && ((s.goalId !== undefined && goalIds.includes(s.goalId)) || s.id === homeworkStepId(appointmentId));
    this.#steps = this.#steps.filter((s) => !gone(s));
    this.#tell({
      type: 'AppointmentDeleted',
      appointmentId,
      kind: appointment.type,
      title: appointment.title,
      date: appointment.date,
    });
  }

  #tell(event: GoalEvent): void {
    this.raise(event);
  }

  toFiles(): GoalFiles {
    return {
      goals: this.#goals.map((g) => g.state),
      plan: this.#steps.map((s) => s.state),
      appointments: this.#appointments,
    };
  }

  override takeEvents(): DomainEvent[] {
    return [
      ...super.takeEvents(),
      ...this.#goals.flatMap((g) => g.takeEvents()),
      ...this.#steps.flatMap((s) => s.takeEvents()),
    ];
  }
}
