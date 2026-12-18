import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import { RuleError } from '../RuleError.ts';
import { isResolved } from '../topics/scope.ts';
import type { ResolvedLimit } from '../topics/types.ts';
import { DATE, type GoalKind, type GoalProps, type GoalScope, type ScopeLimit } from './types.ts';

export const GOAL_GONE = 'Dieses Ziel gibt es nicht mehr. Lade die Seite neu.';
export const EXAM_NEEDS_DATE = 'Eine Prüfung braucht ein Datum in der Zukunft.';

export type NewGoal = {
  id: string;
  title: string;
  subject: string;
  kind: GoalKind;
  date?: string;
  aim?: string;
  topicIds: string[];
  limit?: LimitChange;
  listening?: boolean;
  created: string;
};

export type LimitChange = { text: string } & ResolvedLimit;

export type GoalChange = {
  title?: string;
  aim?: string;
  subject?: string;
  topicIds: string[];
  limit?: LimitChange;
  openLimit?: boolean;
  listening?: boolean;
  date?: string;
};

export type ScopeChange = Pick<GoalChange, 'subject' | 'topicIds' | 'limit' | 'openLimit' | 'listening'>;

const newScope = (topicIds: string[], limit: ScopeLimit | undefined, listening: boolean | undefined): GoalScope => ({
  topicIds,
  ...(limit ? { limit } : {}),
  ...(listening ? { listening } : {}),
});

// Why the resolution goes when the words change: it was checked against the old words, not the new ones.
function nextLimit(have: ScopeLimit | undefined, change: LimitChange): ScopeLimit | undefined {
  const text = change.text.trim();
  if (!text) return undefined;
  const resolution: ResolvedLimit = isResolved(change) ? change : text === have?.text && have ? have : {};
  return {
    text,
    ...(resolution.kinds?.length ? { kinds: [...resolution.kinds] } : {}),
    ...(resolution.materialIds?.length ? { materialIds: [...resolution.materialIds] } : {}),
    ...(resolution.tags?.length ? { tags: [...resolution.tags] } : {}),
  };
}

export class Goal extends Entity {
  #props: GoalProps;

  private constructor(props: GoalProps) {
    super(props.id);
    this.#props = props;
  }

  static restore(props: GoalProps): Goal {
    return new Goal(props);
  }

  static checkNew(kind: GoalKind, date: string | undefined, today: string): void {
    if (kind === 'exam' && (!date || date <= today)) throw new KidError(EXAM_NEEDS_DATE);
  }

  static create(input: NewGoal, today: string): Goal {
    Goal.checkNew(input.kind, input.date, today);
    return new Goal({
      id: input.id,
      title: input.title || (input.kind === 'exam' ? 'Prüfung' : 'Vorhaben'),
      subject: input.subject,
      kind: input.kind,
      targetDate: input.date,
      ...(input.aim?.trim() ? { aim: input.aim.trim() } : {}),
      scope: newScope(input.topicIds, input.limit && nextLimit(undefined, input.limit), input.listening),
      status: 'active',
      created: input.created,
    });
  }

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
    return this.#props.scope.topicIds;
  }

  get aim(): string | undefined {
    return this.#props.aim;
  }

  get limit(): ScopeLimit | undefined {
    return this.#props.scope.limit;
  }

  get limitOpen(): boolean {
    return !!this.#props.scope.limit && !isResolved(this.#props.scope.limit);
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
    if (change.aim !== undefined) {
      if (change.aim.trim()) p.aim = change.aim.trim();
      else delete p.aim;
    }
    p.scope = this.scopeAfter(change);
    if (change.subject) p.subject = change.subject;
    if (change.date !== undefined) {
      if (change.date) p.targetDate = change.date;
      else delete p.targetDate;
    }
  }

  // Why the subject and openLimit drop the resolution: materials and tags of the old subject, or ones that no longer
  // fit the topics, would narrow wrongly; the kid's words stay so Ibis resolves them again.
  scopeAfter(change: ScopeChange): GoalScope {
    const have = this.#props.scope.limit;
    const subjectMoves = !!change.subject && change.subject !== this.#props.subject;
    const kept = have && (subjectMoves || change.openLimit) ? { text: have.text } : have;
    const limit = change.limit ? nextLimit(kept, change.limit) : kept;
    const listening = change.listening ?? (subjectMoves ? undefined : this.#props.scope.listening);
    return newScope(change.topicIds, limit, listening);
  }

  followTopicMerge(fromId: string, intoId: string): void {
    const scope = this.#props.scope;
    if (scope.topicIds.includes(fromId))
      scope.topicIds = [...new Set(scope.topicIds.map((id) => (id === fromId ? intoId : id)))];
  }

  drop(): void {
    this.#props.status = 'dropped';
  }

  finish(): void {
    this.#props.status = 'done';
  }

  // Why the exam date: it may have moved since the step was done, and an exam gets no open step on or after it.
  openStep(stepId: string, stepDate: string): void {
    const p = this.#props;
    const reopens = p.status === 'done' && p.kind === 'topic';
    if (!reopens && p.status !== 'active')
      throw new RuleError(
        'Dieses Ziel ist beendet. Plane neue Schritte in einem neuen Ziel.',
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
