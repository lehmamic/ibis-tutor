import { Entity } from '../Entity.ts';
import type { PlanStepChanged, StepChange } from './events.ts';
import type { PlanStepProps, StepMedium, StepResult, StepStatus } from './types.ts';

export const STEP_GONE = 'Diesen Schritt gibt es nicht mehr. Lade die Seite neu.';

export type StepUpdate = { date?: string; status?: StepStatus; result?: StepResult; medium?: StepMedium };

export class PlanStep extends Entity {
  #props: PlanStepProps;

  private constructor(props: PlanStepProps) {
    super(props.id);
    this.#props = props;
  }

  static restore(props: PlanStepProps): PlanStep {
    return new PlanStep(props);
  }

  get state(): Readonly<PlanStepProps> {
    return this.#props;
  }

  get goalId(): string | undefined {
    return this.#props.goalId;
  }

  get date(): string {
    return this.#props.date;
  }

  get status(): StepStatus {
    return this.#props.status;
  }

  get topicId(): string | undefined {
    return this.#props.topicId;
  }

  get isOpen(): boolean {
    return this.#props.status === 'open';
  }

  update(change: StepUpdate, now: string): void {
    const p = this.#props;
    if (change.date) p.date = change.date;
    if (change.status) {
      p.status = change.status;
      if (change.status === 'done') p.doneAt = now;
      else delete p.doneAt;
    }
    if (change.result) p.result = change.result;
    if (change.medium) p.medium = change.medium;
    const what: StepChange =
      change.status === 'done'
        ? 'ticked off'
        : change.status === 'skipped'
          ? 'skipped'
          : change.date
            ? 'moved'
            : 'changed';
    const event: PlanStepChanged = {
      type: 'PlanStepChanged',
      stepId: p.id,
      title: p.title,
      change: what,
      ...(what === 'moved' ? { date: change.date } : {}),
    };
    this.raise(event);
  }

  align(subject: string, topicId: string | undefined): void {
    this.#props.subject = subject;
    if (topicId) this.#props.topicId = topicId;
    else delete this.#props.topicId;
  }

  followTopicMerge(fromId: string, intoId: string): void {
    if (this.#props.topicId === fromId) this.#props.topicId = intoId;
  }
}
