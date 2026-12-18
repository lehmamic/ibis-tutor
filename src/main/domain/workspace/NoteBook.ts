import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import type { SheetFeedbackChanged, SheetFeedbackGiven, SheetFeedbackRemoved } from './events.ts';
import { feedbackText } from './sheetFeedback.ts';
import { cleanText } from './text.ts';
import type { Author, Note, NoteFeedback } from './types.ts';

export const NOTE_LENGTH = 300;

export type NoteFiles = { notes: Note[] };

export type Fresh = { id: string; now: string };

const noteGone = () => new RuleError('Diese Notiz gibt es nicht mehr.', 'Unknown note id.');

const copyOf = (note: Note): Note => ({ ...note, ...(note.feedback ? { feedback: { ...note.feedback } } : {}) });

const NOT_THE_KIDS = new RuleError(
  'Diese Notiz ändern nur die Eltern.',
  'The kid changes only its own sheet feedback.',
);

export type FeedbackPlace = { subject: string; topicId?: string };

const cleanNote = (text: unknown): string => {
  const clean = cleanText(text, NOTE_LENGTH);
  if (!clean) throw new RuleError('Die Notiz ist leer.', 'Empty note.');
  return clean;
};

const newsOf = ({ id, subject, topicId }: Note, { reason, code, sheetId, n }: NoteFeedback) => ({
  noteId: id,
  reason,
  code,
  sheetId,
  ...(n ? { n } : {}),
  ...(subject ? { subject } : {}),
  ...(topicId ? { topicId } : {}),
});

export class NoteBook extends Entity {
  #notes: Note[];

  private constructor(kidId: string, notes: Note[]) {
    super(kidId);
    this.#notes = notes.map(copyOf);
  }

  static restore(kidId: string, notes: Note[]): NoteBook {
    return new NoteBook(kidId, notes);
  }

  toFiles(): NoteFiles {
    return { notes: this.list() };
  }

  list(subject?: string): Note[] {
    return this.#notes.filter((n) => !subject || !n.subject || n.subject === subject).map(copyOf);
  }

  add(subject: string | undefined, text: unknown, by: Author, fresh: Fresh): Note {
    const note: Note = {
      id: fresh.id,
      ...(subject ? { subject } : {}),
      text: cleanNote(text),
      by,
      created: fresh.now,
      updated: fresh.now,
    };
    this.#notes.push(note);
    return copyOf(note);
  }

  update(id: string, text: unknown, now: string, by: Author): Note {
    const note = this.#found(id);
    if (by === 'ibis' && note.by !== 'ibis')
      throw note.by === 'kid'
        ? new RuleError(
            'Diese Notiz ist vom Kind.',
            'This note is feedback from the kid; only the kid or the parents change it.',
          )
        : new RuleError('Diese Notiz ist von den Eltern.', 'This note is from the parents; only they change it.');
    note.text = cleanNote(text);
    note.updated = now;
    return copyOf(note);
  }

  correct(id: string, subject: string | undefined, text: unknown, now: string): Note {
    const note = this.#found(id);
    note.text = cleanNote(text);
    if (note.subject !== subject) delete note.topicId;
    if (subject) note.subject = subject;
    else delete note.subject;
    note.updated = now;
    return copyOf(note);
  }

  addFeedback({ subject, topicId }: FeedbackPlace, feedback: NoteFeedback, text: unknown, fresh: Fresh): Note {
    const note: Note = {
      id: fresh.id,
      subject,
      ...(topicId ? { topicId } : {}),
      text: feedbackText(feedback.reason, text, NOTE_LENGTH),
      by: 'kid',
      feedback: { ...feedback },
      created: fresh.now,
      updated: fresh.now,
    };
    this.#notes.push(note);
    const event: SheetFeedbackGiven = { type: 'SheetFeedbackGiven', ...newsOf(note, feedback), text: note.text };
    this.raise(event);
    return copyOf(note);
  }

  changeFeedback(id: string, text: unknown, now: string): Note {
    const { note, feedback } = this.#ownFeedback(id);
    note.text = feedbackText(feedback.reason, text, NOTE_LENGTH);
    note.updated = now;
    const event: SheetFeedbackChanged = { type: 'SheetFeedbackChanged', ...newsOf(note, feedback), text: note.text };
    this.raise(event);
    return copyOf(note);
  }

  removeFeedback(id: string): void {
    const { note, feedback } = this.#ownFeedback(id);
    this.remove(id);
    const event: SheetFeedbackRemoved = { type: 'SheetFeedbackRemoved', ...newsOf(note, feedback) };
    this.raise(event);
  }

  remove(id: string): void {
    this.#found(id);
    this.#notes = this.#notes.filter((n) => n.id !== id);
  }

  #ownFeedback(id: string): { note: Note; feedback: NoteFeedback } {
    const note = this.#found(id);
    if (note.by !== 'kid' || !note.feedback) throw NOT_THE_KIDS;
    return { note, feedback: note.feedback };
  }

  #found(id: string): Note {
    const note = this.#notes.find((n) => n.id === id);
    if (!note) throw noteGone();
    return note;
  }
}
