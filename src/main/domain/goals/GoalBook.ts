// GoalBook.ts – The goals, plan steps and appointments of one kid: the changes that span them (a goal and its
// steps and exam appointment) and the domain events they raise.
import type { DomainEvent } from '../DomainEvent.ts';
import { Entity } from '../Entity.ts';
import type { GoalEvent, NamedTopic } from './events.ts';
import { Goal, type GoalChange } from './Goal.ts';
import { PlanStep } from './PlanStep.ts';
import type { AppointmentProps, GoalProps, PlanStepProps } from './types.ts';

export type GoalFiles = { goals: GoalProps[]; plan: PlanStepProps[]; appointments: AppointmentProps[] };

// The topic an open step of the goal keeps (undefined: it practises the goal's topics, or the whole subject).
export type StepTopic = (goal: Readonly<GoalProps>, topicId: string | undefined) => string | undefined;

export const homeworkStepId = (appointmentId: string) => 'hw-' + appointmentId;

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

  // The exam of a subject on a day: two goals for the same exam share it.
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
    });
  }

  // For an exam, its appointment changes along. Open steps follow the goal (stepTopic); the ones that are now on
  // or after the exam date are removed, so Ibis plans again.
  changeGoal(goal: Goal, change: GoalChange, newTopics: NamedTopic[], stepTopic: StepTopic): void {
    const before = { title: goal.title, date: goal.targetDate, topicIds: goal.topicIds };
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
      after: { title: goal.title, date: goal.targetDate, topicIds: goal.topicIds },
      newTopics,
      removedSteps: late.length,
    });
  }

  // A goal is dropped: its open steps go away, and an exam's appointment too. Dropping it twice does nothing.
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

  // The plan of one goal from today on: its open steps from today are replaced, done and skipped steps stay.
  replacePlan(goalId: string, steps: PlanStepProps[], today: string): void {
    const keep = this.#steps.filter((s) => s.goalId !== goalId || !s.isOpen || s.date < today);
    this.#steps = [...keep, ...steps.map(PlanStep.restore)].sort((a, b) => a.date.localeCompare(b.date));
    this.#tell({ type: 'PlanWritten', goalId, title: this.goal(goalId)?.title ?? '', steps: steps.length });
  }

  // A topic went into another one (TopicMerged): goals and plan steps take the id of the topic it went into.
  followTopicMerge(fromId: string, intoId: string): void {
    for (const g of this.#goals) g.followTopicMerge(fromId, intoId);
    for (const s of this.#steps) s.followTopicMerge(fromId, intoId);
  }

  // Did the kid choose this topic: an active goal or an open step is about it (isHere: an id stands for it)?
  choosesTopic(isHere: (topicId: string | undefined) => boolean): boolean {
    return (
      this.#goals.some((g) => g.isActive && g.topicIds.some(isHere)) ||
      this.#steps.some((s) => s.isOpen && isHere(s.topicId))
    );
  }

  // Is a goal, a step or an appointment of this subject? Then the subject stays.
  usesSubject(subjectId: string): boolean {
    return (
      this.#goals.some((g) => g.subject === subjectId) ||
      this.#steps.some((s) => s.state.subject === subjectId) ||
      this.#appointments.some((a) => a.subject === subjectId)
    );
  }

  // A topic goal whose steps are all done or skipped is finished.
  finishIfDone(goalId: string | undefined): void {
    const goal = this.goal(goalId);
    if (!goal || !goal.isActive || goal.kind !== 'topic') return;
    const steps = this.#steps.filter((s) => s.goalId === goalId);
    if (steps.length && steps.every((s) => !s.isOpen)) goal.finish();
  }

  // An exam entered elsewhere (an older version) gets its goal and a first plan by the fixed rule at start.
  planExam(goal: Goal, steps: PlanStepProps[], appointment: Readonly<AppointmentProps>): void {
    this.#goals.push(goal);
    this.#steps.push(...steps.map(PlanStep.restore));
    this.#tell({ type: 'ExamPlannedByRule', goalId: goal.id, title: appointment.title, date: appointment.date });
  }

  // Homework entered elsewhere gets its step at start (no news: the kid entered it).
  addHomeworkStep(step: PlanStepProps): void {
    this.#steps.push(PlanStep.restore(step));
  }

  // Exams that are over are finished goals: their open steps stay, but Ibis does not plan for them any more.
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

  // An appointment is deleted: an exam's goals are dropped, and their open steps (or the homework's step) go away.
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
