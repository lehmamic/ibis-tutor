import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { Subject } from '../kids/types.ts';
import { sameName } from '../topics/Topic.ts';
import type { SubjectAdded } from './events.ts';

export type SubjectFiles = { subjects: Subject[] };

export type NewSubject = { name: string; color?: string; book?: string };

const COLOR = /^#[0-9a-f]{6}$/i;
const MAX_BLOCKS = 6;

export const SUBJECT_NAME_NEEDED = 'Gib dem Fach einen Namen.';

// Why 20: every subject id the app takes has at most 20 characters, the number included.
function newSubjectId(name: string, subjects: Subject[]): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 16) || 'fach';
  let id = base;
  for (let n = 2; subjects.some((s) => s.id === id); n++) id = base + '-' + n;
  return id;
}

export class SubjectList extends Entity {
  #subjects: Subject[];

  private constructor(kidId: string, subjects: Subject[]) {
    super(kidId);
    this.#subjects = subjects.map((s) => ({ ...s, stumblingBlocks: [...(s.stumblingBlocks ?? [])] }));
  }

  static restore(kidId: string, subjects: Subject[]): SubjectList {
    return new SubjectList(kidId, subjects);
  }

  list(): Subject[] {
    return this.#subjects.map((s) => ({ ...s, stumblingBlocks: [...s.stumblingBlocks] }));
  }

  toFiles(): SubjectFiles {
    return { subjects: this.list() };
  }

  has(id: string): boolean {
    return this.#subjects.some((s) => s.id === id);
  }

  byId(id: string | undefined): Subject | undefined {
    const found = this.#subjects.find((s) => s.id === id);
    return found && { ...found, stumblingBlocks: [...found.stumblingBlocks] };
  }

  named(name: string): Subject | undefined {
    const found = this.#subjects.find((s) => sameName(s.name, name));
    return found && this.byId(found.id);
  }

  add(input: NewSubject, palette: readonly string[]): Subject {
    const name = String(input.name ?? '').trim();
    if (this.named(name.slice(0, 30))) throw new KidError(`Das Fach «${name}» gibt es schon.`);
    const subject = this.findOrMake(input, false, palette);
    const event: SubjectAdded = { type: 'SubjectAdded', subjectId: subject.id, name: subject.name };
    this.raise(event);
    return subject;
  }

  // Why no event: the approval tells about the material.
  findOrMake(input: NewSubject, fromMaterial: boolean, palette: readonly string[]): Subject {
    const name = String(input.name ?? '')
      .trim()
      .slice(0, 30);
    if (!name) throw new KidError(SUBJECT_NAME_NEEDED);
    const found = this.named(name);
    if (found) return found;
    const subject: Subject = {
      id: newSubjectId(name, this.#subjects),
      name,
      color: input.color && COLOR.test(input.color) ? input.color : palette[this.#subjects.length % palette.length],
      book: String(input.book ?? '')
        .trim()
        .slice(0, 60),
      level: 1,
      stumblingBlocks: [],
      material: 0,
      ...(fromMaterial ? { fromMaterial: true } : {}),
    };
    this.#subjects.push(subject);
    return this.byId(subject.id)!;
  }

  materialArrived(subjectId: string, blocks: readonly string[]): void {
    const to = this.#subjects.find((s) => s.id === subjectId);
    if (!to) return;
    to.material = (to.material || 0) + 1;
    to.stumblingBlocks = [...new Set([...blocks, ...to.stumblingBlocks])].slice(0, MAX_BLOCKS);
  }

  materialLeft(
    fromId: string,
    toId: string,
    blocks: readonly string[],
    stillGiven: ReadonlySet<string>,
  ): Subject | undefined {
    this.materialArrived(toId, blocks);
    const from = this.#subjects.find((s) => s.id === fromId);
    if (!from) return undefined;
    from.material = Math.max(0, (from.material || 0) - 1);
    from.stumblingBlocks = from.stumblingBlocks.filter((b) => !blocks.includes(b) || stillGiven.has(b));
    return from.fromMaterial && from.material === 0 ? this.byId(from.id) : undefined;
  }

  remove(id: string): void {
    this.#subjects = this.#subjects.filter((s) => s.id !== id);
  }

  setLevel(subjectId: string, level: number, sessionId?: string): void {
    const subject = this.#subjects.find((s) => s.id === subjectId);
    if (!subject) return;
    subject.level = level;
    if (sessionId !== undefined) subject.levelSession = sessionId;
  }

  levelMovedBy(subjectId: string, sessionId: string): boolean {
    return this.#subjects.find((s) => s.id === subjectId)?.levelSession === sessionId;
  }
}
