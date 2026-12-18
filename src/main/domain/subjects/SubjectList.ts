import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { Subject } from '../kids/types.ts';
import { bareProfile } from '../languages/cleanLanguageProfile.ts';
import { isForeign, ofLanguage, sameLanguage } from '../languages/languageTag.ts';
import type { LanguageProfile, LanguageTag } from '../languages/types.ts';
import { sameName } from '../topics/Topic.ts';
import type { SubjectAdded } from './events.ts';

export const SUBJECT_GONE = 'Dieses Fach gibt es nicht mehr. Lade die Seite neu.';
export const LANGUAGE_NOT_HERE = 'Diese Sprache gehört nicht zu diesem Fach.';

export type SubjectFiles = { subjects: Subject[] };

export type NewSubject = { name: string; color?: string; book?: string };

const COLOR = /^#[0-9a-f]{6}$/i;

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
    this.#subjects = subjects.map((s) => ({ ...s }));
  }

  static restore(kidId: string, subjects: Subject[]): SubjectList {
    return new SubjectList(kidId, subjects);
  }

  list(): Subject[] {
    return this.#subjects.map((s) => ({ ...s }));
  }

  toFiles(): SubjectFiles {
    return { subjects: this.list() };
  }

  has(id: string): boolean {
    return this.#subjects.some((s) => s.id === id);
  }

  byId(id: string | undefined): Subject | undefined {
    const found = this.#subjects.find((s) => s.id === id);
    return found && { ...found };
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
      material: 0,
      ...(fromMaterial ? { fromMaterial: true } : {}),
    };
    this.#subjects.push(subject);
    return this.byId(subject.id)!;
  }

  materialArrived(subjectId: string): void {
    const to = this.#subjects.find((s) => s.id === subjectId);
    if (to) to.material = (to.material || 0) + 1;
  }

  materialLeft(fromId: string, toId: string): Subject | undefined {
    this.materialArrived(toId);
    const from = this.#subjects.find((s) => s.id === fromId);
    if (!from) return undefined;
    from.material = Math.max(0, (from.material || 0) - 1);
    return from.fromMaterial && from.material === 0 ? this.byId(from.id) : undefined;
  }

  // Why what is there wins: the parents approved it; a later job only fills in what nobody has said yet.
  learnLanguages(subjectId: string, found: readonly LanguageProfile[]): void {
    const subject = this.#subjects.find((s) => s.id === subjectId);
    if (!subject || !found.length) return;
    const have = subject.languages ?? [];
    const filledIn = have.map((own) => ({ ...found.find((f) => sameLanguage(f.tag, own.tag)), ...own }));
    subject.languages = [...filledIn, ...found.filter((f) => !ofLanguage(have, f.tag))];
  }

  // Why the first one: it is the main language, the one an untagged word of the subject is in.
  changeLanguages(subjectId: string, tags: readonly LanguageTag[]): Subject {
    const subject = this.#known(subjectId);
    const languages: LanguageProfile[] = [];
    for (const tag of tags) {
      if (ofLanguage(languages, tag)) continue;
      const own = ofLanguage(subject.languages, tag);
      languages.push(own ? { ...own, tag } : bareProfile(tag));
    }
    subject.languages = languages;
    if (!languages.some((l) => isForeign(l.tag))) delete subject.listening;
    return this.byId(subjectId)!;
  }

  setListening(subjectId: string, on: boolean): Subject {
    const subject = this.#known(subjectId);
    if (on) subject.listening = true;
    else delete subject.listening;
    return this.byId(subjectId)!;
  }

  chooseVoice(subjectId: string, tag: LanguageTag, voice: string | undefined): Subject {
    const subject = this.#known(subjectId);
    const own = ofLanguage(subject.languages, tag);
    if (!own) throw new KidError(LANGUAGE_NOT_HERE);
    subject.languages = subject.languages!.map((l) => {
      if (l !== own) return l;
      const { voice: _, ...rest } = l;
      return voice ? { ...rest, voice } : rest;
    });
    return this.byId(subjectId)!;
  }

  #known(subjectId: string): Subject {
    const subject = this.#subjects.find((s) => s.id === subjectId);
    if (!subject) throw new KidError(SUBJECT_GONE);
    return subject;
  }

  remove(id: string): void {
    this.#subjects = this.#subjects.filter((s) => s.id !== id);
  }
}
