import type { TutorView } from '../../../shared/views/ibis.ts';
import type { IPracticeEpisode, PracticeEnd, PracticePart } from '../../application/abstractions/IIbisSessions.ts';
import { Episode } from './Episode.ts';

export type PracticeHooks = {
  onView: (view: TutorView) => void;
  onFinished: (summary: string, right: number, total: number) => void;
};

const MAX_NOTES = 5;

export type PracticeOpening = { startedAt: string; view: PracticePart };

export class PracticeEpisode extends Episode implements IPracticeEpisode {
  readonly kind = 'practice';
  readonly startedAt: string;
  private readonly hooks: PracticeHooks;
  private part: PracticePart;
  private coach?: { id: number; text: string; noteOf?: string };
  private notes?: { shownId: string; texts: string[] };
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
    this.coach = { id: (this.coach?.id ?? 0) + 1, text, noteOf: this.keepNextToTask(text) };
    this.changed();
  }

  private keepNextToTask(text: string): string | undefined {
    const task = this.part.task;
    if (!task?.waiting) return undefined;
    const before = this.notes?.shownId === task.shownId ? this.notes.texts : [];
    this.notes = { shownId: task.shownId, texts: [...before, text].slice(-MAX_NOTES) };
    return task.shownId;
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
    const task = this.part.task;
    return {
      ...this.part,
      task: task && this.notes?.shownId === task.shownId ? { ...task, notes: this.notes.texts } : task,
      id: this.id,
      status: this.status,
      error: this.error,
      coach: this.coach && !this.coach.noteOf ? { id: this.coach.id, text: this.coach.text } : undefined,
      kidQuestion: this.kidQuestion,
    };
  }

  protected changed(): void {
    this.hooks.onView(this.view());
  }
}
