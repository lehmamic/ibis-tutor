import type { TaskModel, TutorView } from '../../../shared/views/ibis.ts';
import type { SpokenText } from '../../../shared/views/languages.ts';
import type { IPracticeEpisode, PracticeEnd, PracticePart } from '../abstractions/IIbisSessions.ts';
import { Episode, type EpisodePorts } from './Episode.ts';

export type PracticeHooks = {
  onView: (view: TutorView) => void;
  onFinished: (end: PracticeEnd) => void;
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
  private model?: { shownId: string; shown: TaskModel };
  private kidQuestion?: string;
  private speech?: SpokenText & { id: number };

  constructor(kidId: string, opening: PracticeOpening, hooks: PracticeHooks, ports: EpisodePorts) {
    super(kidId, ports);
    this.startedAt = opening.startedAt;
    this.part = opening.view;
    this.hooks = hooks;
  }

  get isDone(): boolean {
    return this.status === 'done';
  }

  get hasBegun(): boolean {
    return this.okTurns > 0 || !!this.part.task || !!this.coach;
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

  showModel(model: TaskModel): boolean {
    const { task, mode } = this.part;
    if (!task || mode === 'test') return false;
    this.model = { shownId: task.shownId, shown: model };
    this.changed();
    return true;
  }

  speak(text: SpokenText): void {
    this.speech = { ...text, id: (this.speech?.id ?? 0) + 1 };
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
    this.hooks.onFinished(end);
  }

  view(): TutorView {
    return {
      ...this.part,
      task: this.taskWithExtras(),
      id: this.id,
      status: this.status,
      error: this.error,
      coach: this.coach && !this.coach.noteOf ? { id: this.coach.id, text: this.coach.text } : undefined,
      kidQuestion: this.kidQuestion,
      ...(this.speech ? { speech: this.speech } : {}),
    };
  }

  private taskWithExtras(): TutorView['task'] {
    const task = this.part.task;
    if (!task) return undefined;
    return {
      ...task,
      ...(this.notes?.shownId === task.shownId ? { notes: this.notes.texts } : {}),
      ...(this.model?.shownId === task.shownId ? { model: this.model.shown } : {}),
    };
  }

  protected changed(): void {
    this.hooks.onView(this.view());
  }
}
