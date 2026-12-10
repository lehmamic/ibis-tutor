import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import { cleanText } from './text.ts';
import type { Author, Note } from './types.ts';

export const NOTE_LENGTH = 300;

export type NoteFiles = { notes: Note[] };

export type Fresh = { id: string; now: string };

const noteGone = () => new RuleError('Diese Notiz gibt es nicht mehr.', 'Unknown note id.');

const cleanNote = (text: unknown): string => {
  const clean = cleanText(text, NOTE_LENGTH);
  if (!clean) throw new RuleError('Die Notiz ist leer.', 'Empty note.');
  return clean;
};

export class NoteBook extends Entity {
  #notes: Note[];

  private constructor(kidId: string, notes: Note[]) {
    super(kidId);
    this.#notes = notes.map((n) => ({ ...n }));
  }

  static restore(kidId: string, notes: Note[]): NoteBook {
    return new NoteBook(kidId, notes);
  }

  toFiles(): NoteFiles {
    return { notes: this.list() };
  }

  list(subject?: string): Note[] {
    return this.#notes.filter((n) => !subject || !n.subject || n.subject === subject).map((n) => ({ ...n }));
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
    return { ...note };
  }

  update(id: string, text: unknown, now: string, by: Author): Note {
    const note = this.#found(id);
    if (by === 'ibis' && note.by === 'parents')
      throw new RuleError('Diese Notiz ist von den Eltern.', 'This note is from the parents; only they change it.');
    note.text = cleanNote(text);
    note.updated = now;
    return { ...note };
  }

  correct(id: string, subject: string | undefined, text: unknown, now: string): Note {
    const note = this.#found(id);
    note.text = cleanNote(text);
    if (subject) note.subject = subject;
    else delete note.subject;
    note.updated = now;
    return { ...note };
  }

  remove(id: string): void {
    this.#found(id);
    this.#notes = this.#notes.filter((n) => n.id !== id);
  }

  #found(id: string): Note {
    const note = this.#notes.find((n) => n.id === id);
    if (!note) throw noteGone();
    return note;
  }
}
