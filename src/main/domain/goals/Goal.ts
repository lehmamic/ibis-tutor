// Goal.ts – A learning goal: an exam (with a date in the future) or a topic to learn.
import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import { RuleError } from '../RuleError.ts';
import { DATE, type GoalKind, type GoalProps, type TopicLevel } from './types.ts';

export const GOAL_GONE = 'Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.';
export const EXAM_NEEDS_DATE = 'Eine Prüfung braucht ein Datum in der Zukunft.';

export type NewGoal = {
  id: string;
  title: string;
  subject: string;
  kind: GoalKind;
  date?: string;
  topics: string[];
  topicIds: string[];
  created: string;
};

export type GoalChange = {
  title?: string;
  topics?: string[];
  subject?: string;
  topicIds: string[];
  // A new date; "" takes the date away.
  date?: string;
};

export class Goal extends Entity {
  #props: GoalProps;

  private constructor(props: GoalProps) {
    super(props.id);
    this.#props = props;
  }

  static restore(props: GoalProps): Goal {
    return new Goal(props);
  }

  // The rule for a new goal: an exam needs a date in the future. Checked before anything else is made for it.
  static checkNew(kind: GoalKind, date: string | undefined, today: string): void {
    if (kind === 'exam' && (!date || date <= today)) throw new KidError(EXAM_NEEDS_DATE);
  }

  static create(input: NewGoal, today: string): Goal {
    Goal.checkNew(input.kind, input.date, today);
    return new Goal({
      id: input.id,
      title: input.title || (input.kind === 'exam' ? 'Prüfung' : 'Thema'),
      subject: input.subject,
      kind: input.kind,
      targetDate: input.date,
      topics: input.topics,
      ...(input.topicIds.length ? { topicIds: input.topicIds } : {}),
      status: 'active',
      created: input.created,
    });
  }

  // The rules for a new date of this goal ("" takes the date away).
  checkDate(date: string, today: string): void {
    if (date && !DATE.test(date)) throw new KidError('Dieses Datum gibt es nicht.');
    if (date && date <= today) throw new KidError('Das Datum muss in der Zukunft liegen.');
    if (!date && this.#props.kind === 'exam') throw new KidError(EXAM_NEEDS_DATE);
  }

  get state(): Readonly<GoalProps> {
    return this.#props;
  }

  get title(): string {
    return this.#props.title;
  }

  get subject(): string {
    return this.#props.subject;
  }

  get kind(): GoalKind {
    return this.#props.kind;
  }

  get targetDate(): string | undefined {
    return this.#props.targetDate;
  }

  get appointmentId(): string | undefined {
    return this.#props.appointmentId;
  }

  get topicIds(): string[] {
    return this.#props.topicIds ?? [];
  }

  get status(): GoalProps['status'] {
    return this.#props.status;
  }

  get isActive(): boolean {
    return this.#props.status === 'active';
  }

  linkAppointment(appointmentId: string): void {
    this.#props.appointmentId = appointmentId;
  }

  change(change: GoalChange): void {
    const p = this.#props;
    if (change.title !== undefined) p.title = change.title || p.title;
    if (change.topics) p.topics = change.topics;
    if (change.subject) p.subject = change.subject;
    if (change.topicIds.length) p.topicIds = change.topicIds;
    else delete p.topicIds;
    if (change.date !== undefined) {
      if (change.date) p.targetDate = change.date;
      else delete p.targetDate;
    }
  }

  // A topic went into another one: the goal is about the one that took over (topicLevels follow merges when read).
  followTopicMerge(fromId: string, intoId: string): void {
    const ids = this.#props.topicIds;
    if (ids?.includes(fromId)) this.#props.topicIds = [...new Set(ids.map((id) => (id === fromId ? intoId : id)))];
  }

  drop(): void {
    this.#props.status = 'dropped';
  }

  // How well the kid knows each topic (planning together). The caller worked out the keys.
  rateTopics(levels: Record<string, TopicLevel>): void {
    this.#props.topicLevels = levels;
  }

  // A topic goal is done when no step is open any more.
  finish(): void {
    this.#props.status = 'done';
  }

  // A step of this goal (on stepDate) is opened again. A topic goal that was done only because no step was open
  // any more is active again: the same rule, the other way. A dropped goal or an exam that is over stays closed,
  // and an exam gets no open step on or after its date (it may have moved since the step was done).
  openStep(stepId: string, stepDate: string): void {
    const p = this.#props;
    const reopens = p.status === 'done' && p.kind === 'topic';
    if (!reopens && p.status !== 'active')
      throw new RuleError(
        'Dieses Lernziel ist beendet. Plane neue Schritte in einem neuen Lernziel.',
        `Goal ${p.id} is ${p.status}: its steps cannot be opened again.`,
      );
    if (p.kind === 'exam' && p.targetDate && stepDate >= p.targetDate)
      throw new RuleError(
        'Dieser Schritt liegt nach der Prüfung. Verschieb ihn zuerst oder lass ihn erledigt.',
        `Step ${stepId} is on or after the exam date ${p.targetDate}. Move it first (date) or leave it.`,
      );
    if (reopens) p.status = 'active';
  }
}
