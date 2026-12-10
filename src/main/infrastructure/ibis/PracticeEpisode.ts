import type { TutorView } from '../../../shared/views/ibis.ts';
import type { IPracticeEpisode, PracticeEnd, PracticePart } from '../../application/abstractions/IIbisSessions.ts';
import { Episode } from './Episode.ts';

export type PracticeHooks = {
  onView: (view: TutorView) => void;
  onFinished: (summary: string, right: number, total: number) => void;
};

export type PracticeOpening = { startedAt: string; view: PracticePart };

export class PracticeEpisode extends Episode implements IPracticeEpisode {
  readonly kind = 'practice';
  readonly startedAt: string;
  private readonly hooks: PracticeHooks;
  private part: PracticePart;
  private coach?: { id: number; text: string };
  private kidQuestion?: string;

  constructor(kidId: string, opening: PracticeOpening, hooks: PracticeHooks) {
    super(kidId);
    this.startedAt = opening.startedAt;
    this.part = opening.view;
    this.hooks = hooks;
  }

  get isDone(): boolean {
    return this.status === 'done';
  }

  close(): void {
    this.stop();
  }

  show(view: PracticePart): void {
    this.part = view;
    this.changed();
  }

  say(text: string): void {
    this.coach = { id: (this.coach?.id ?? 0) + 1, text };
    this.changed();
  }

  ask(text: string): void {
    this.kidQuestion = text;
    this.tell('[kid] ' + text);
    this.changed();
  }

  finished(end: PracticeEnd): void {
    this.part = { ...(end.view ?? this.part), summary: end.summary || undefined };
    this.markDone();
    this.changed();
    this.hooks.onFinished(end.summary, end.right, end.total);
  }

  view(): TutorView {
    return {
      ...this.part,
      id: this.id,
      status: this.status,
      error: this.error,
      coach: this.coach,
      kidQuestion: this.kidQuestion,
    };
  }

  protected changed(): void {
    this.hooks.onView(this.view());
  }
}
