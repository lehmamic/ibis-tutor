import { Entity } from '../Entity.ts';
import { addressKey } from '../material/webAddress.ts';
import { RuleError } from '../RuleError.ts';
import { cleanText, sameWords } from './text.ts';
import { type Author, type Contact, CONTACT_ROLES, type ReportedGap, type SourceNotesFile } from './types.ts';

export const PURPOSE_LENGTH = 160;
export const GAP_LENGTH = 200;
const NAME_LENGTH = 60;
const REACH_LENGTH = 120;

export type SourceFiles = { sources: SourceNotesFile };

export type Fresh = { id: string; now: string };

export type ContactInput = { subject?: string; role?: unknown; name?: unknown; reach?: unknown };

const gapGone = () => new RuleError('Diese Lücke gibt es nicht mehr.', 'Unknown gap id.');
const contactGone = () => new RuleError('Diese Ansprechperson gibt es nicht mehr.', 'Unknown contact id.');

export class SourceNotes extends Entity {
  #purposes: Record<string, string>;
  #gaps: ReportedGap[];
  #contacts: Contact[];
  #rejected: string[];

  private constructor(kidId: string, file: SourceNotesFile) {
    super(kidId);
    this.#purposes = { ...file.purposes };
    this.#gaps = file.gaps.map((g) => ({ ...g }));
    this.#contacts = file.contacts.map((c) => ({ ...c }));
    this.#rejected = [...(file.rejected ?? [])];
  }

  static restore(kidId: string, file: SourceNotesFile): SourceNotes {
    return new SourceNotes(kidId, file);
  }

  toFiles(): SourceFiles {
    return {
      sources: {
        purposes: { ...this.#purposes },
        gaps: this.#gaps.map((g) => ({ ...g })),
        contacts: this.#contacts.map((c) => ({ ...c })),
        rejected: [...this.#rejected],
      },
    };
  }

  purpose(materialId: string): string | undefined {
    return this.#purposes[materialId];
  }

  setPurpose(materialId: string, purpose: unknown): string {
    const clean = cleanText(purpose, PURPOSE_LENGTH);
    if (clean) this.#purposes[materialId] = clean;
    else delete this.#purposes[materialId];
    return clean;
  }

  rejected(): string[] {
    return [...this.#rejected];
  }

  // Why the address and not the find: a later search must never bring the same page again.
  reject(url: string): void {
    const key = addressKey(url);
    if (key && !this.#rejected.includes(key)) this.#rejected.push(key);
  }

  isRejected(url: string): boolean {
    const key = addressKey(url);
    return !!key && this.#rejected.includes(key);
  }

  gaps(subject?: string): ReportedGap[] {
    return this.#gaps.filter((g) => !subject || g.subject === subject).map((g) => ({ ...g }));
  }

  reportGap(subject: string, topicId: string | undefined, text: unknown, by: Author, fresh: Fresh): ReportedGap {
    const clean = cleanText(text, GAP_LENGTH);
    if (!clean) throw new RuleError('Beschreib die Lücke.', 'A gap needs a text: what is to learn without a source.');
    const open = this.#gaps.find(
      (g) => !g.closed && g.subject === subject && g.topicId === topicId && sameWords(g.text, clean),
    );
    if (open) return { ...open };
    const gap: ReportedGap = {
      id: fresh.id,
      subject,
      ...(topicId ? { topicId } : {}),
      text: clean,
      by,
      created: fresh.now,
    };
    this.#gaps.push(gap);
    return { ...gap };
  }

  closeGap(id: string, today: string): ReportedGap {
    const gap = this.#gaps.find((g) => g.id === id);
    if (!gap) throw gapGone();
    gap.closed ??= today;
    return { ...gap };
  }

  contacts(subject?: string): Contact[] {
    return this.#contacts.filter((c) => !subject || !c.subject || c.subject === subject).map((c) => ({ ...c }));
  }

  saveContact(id: string, input: ContactInput): Contact {
    const role = CONTACT_ROLES.find((r) => r === input.role) ?? 'other';
    const name = cleanText(input.name, NAME_LENGTH);
    if (!name) throw new RuleError('Gib der Ansprechperson einen Namen.', 'A contact needs a name.');
    const contact: Contact = {
      id,
      ...(input.subject ? { subject: input.subject } : {}),
      role,
      name,
      reach: cleanText(input.reach, REACH_LENGTH),
    };
    const at = this.#contacts.findIndex((c) => c.id === id);
    if (at >= 0) this.#contacts[at] = contact;
    else this.#contacts.push(contact);
    return { ...contact };
  }

  removeContact(id: string): void {
    if (!this.#contacts.some((c) => c.id === id)) throw contactGone();
    this.#contacts = this.#contacts.filter((c) => c.id !== id);
  }
}
