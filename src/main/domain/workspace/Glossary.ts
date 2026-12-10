import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import { cleanLines, cleanText, sameWords } from './text.ts';
import type { GlossaryTerm } from './types.ts';

export const TERM_LENGTH = 60;
export const DEFINITION_LENGTH = 300;
export const EVIDENCE_LENGTH = 300;
const AVOID_LENGTH = 40;

export type GlossaryFiles = { glossary: GlossaryTerm[] };

export type TermInput = { term?: unknown; definition?: unknown; avoid?: unknown; evidence?: unknown };

export type Fresh = { id: string; now: string };

const termGone = () => new RuleError('Diesen Begriff gibt es nicht mehr.', 'Unknown glossary term id.');

function cleanTerm(input: TermInput): Pick<GlossaryTerm, 'term' | 'definition' | 'avoid' | 'evidence'> {
  const term = {
    term: cleanText(input.term, TERM_LENGTH),
    definition: cleanText(input.definition, DEFINITION_LENGTH),
    avoid: cleanLines(input.avoid, 5, AVOID_LENGTH),
    evidence: cleanText(input.evidence, EVIDENCE_LENGTH),
  };
  if (!term.term || !term.definition)
    throw new RuleError('Ein Begriff braucht ein Wort und eine Erklärung.', 'A term needs a term and a definition.');
  if (!term.evidence)
    throw new RuleError(
      'Ein Begriff braucht einen Nachweis.',
      'A term needs evidence: where the kid used it correctly. Add a term only after the kid used it correctly.',
    );
  return term;
}

export class Glossary extends Entity {
  #terms: GlossaryTerm[];

  private constructor(kidId: string, terms: GlossaryTerm[]) {
    super(kidId);
    this.#terms = terms.map((t) => ({ ...t, avoid: [...t.avoid] }));
  }

  static restore(kidId: string, terms: GlossaryTerm[]): Glossary {
    return new Glossary(kidId, terms);
  }

  toFiles(): GlossaryFiles {
    return { glossary: this.list() };
  }

  list(subject?: string): GlossaryTerm[] {
    return this.#terms.filter((t) => !subject || t.subject === subject).map((t) => ({ ...t, avoid: [...t.avoid] }));
  }

  add(subject: string, input: TermInput, fresh: Fresh, vocabulary: readonly string[]): GlossaryTerm {
    const clean = cleanTerm(input);
    this.#checkFree(subject, clean.term, vocabulary);
    const term: GlossaryTerm = { id: fresh.id, subject, ...clean, created: fresh.now, updated: fresh.now };
    this.#terms.push(term);
    return { ...term };
  }

  update(id: string, input: TermInput, now: string, vocabulary: readonly string[]): GlossaryTerm {
    const found = this.#found(id);
    const clean = cleanTerm({
      ...found,
      ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)),
    });
    this.#checkFree(found.subject, clean.term, vocabulary, found);
    Object.assign(found, clean, { updated: now });
    return { ...found };
  }

  remove(id: string): void {
    const found = this.#found(id);
    this.#terms = this.#terms.filter((t) => t !== found);
  }

  #found(id: string): GlossaryTerm {
    const found = this.#terms.find((t) => t.id === id);
    if (!found) throw termGone();
    return found;
  }

  #checkFree(subject: string, term: string, vocabulary: readonly string[], except?: GlossaryTerm): void {
    if (this.#terms.some((t) => t !== except && t.subject === subject && sameWords(t.term, term)))
      throw new RuleError(
        `Den Begriff «${term}» gibt es schon.`,
        `The glossary has «${term}» already; use update_term.`,
      );
    if (vocabulary.some((word) => sameWords(word, term)))
      throw new RuleError(
        `«${term}» ist ein Voci-Wort, kein Fachbegriff.`,
        `«${term}» is a vocabulary word of this subject. Voci are not glossary terms.`,
      );
  }
}
