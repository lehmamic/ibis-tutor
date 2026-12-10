import { createHmac } from 'node:crypto';

const KID_PATH = /([/\\]kids[/\\])([^/\\\s'"`:]+)/g;
// Why this shape: AddKid builds a kid id from the first name and the time in base 36 (`levin-mx1ymdxz`); other ids
// (`ws-mx1ymdxz-0`) carry a counter after the time, so they stay readable.
const KID_ID = /\b[a-z][a-z0-9]*(?:-[a-z0-9]+)*-(?=[0-9a-z]*\d)[k-z][0-9a-z]{7}\b(?!-[0-9a-z])/g;
const SECRETS = [
  /\bsk-ant-[A-Za-z0-9_-]+/g,
  /\bsk-[A-Za-z0-9_-]{20,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\b(token|password|passwort|secret|api[_-]?key|authorization)(["']?\s*[:=]\s*["']?)[^\s"',;]+/gi,
  /[A-Za-z0-9+_=-]{48,}/g,
];

// Why a lower bound: a remembered id is replaced anywhere in the text, so a short one would hide ordinary words.
const MIN_KID_ID_LENGTH = 8;
const PSEUDONYM_LENGTH = 10;

export type RedactorPlaces = { home: string; data?: string };

export class LogRedactor {
  private readonly places: RedactorPlaces;
  private readonly key: string;
  private readonly kids = new Set<string>();

  constructor(places: RedactorPlaces, key: string) {
    this.places = places;
    this.key = key;
  }

  rememberKids(ids: Iterable<string>): void {
    for (const id of ids) if (id.length >= MIN_KID_ID_LENGTH && !id.startsWith('kid-')) this.kids.add(id);
  }

  pseudonym(kidId: string): string {
    return 'kid-' + createHmac('sha256', this.key).update(kidId).digest('hex').slice(0, PSEUDONYM_LENGTH);
  }

  pseudonymOfKid(kidId: string): string {
    this.rememberKids([kidId]);
    return this.pseudonym(kidId);
  }

  redact(text: string): string {
    let result = text;
    for (const id of [...this.kids].sort((a, b) => b.length - a.length))
      result = result.split(id).join(this.pseudonym(id));
    result = result.replace(KID_PATH, (_, kids: string, id: string) =>
      id.startsWith('kid-') ? kids + id : kids + this.pseudonymOfKid(id),
    );
    result = result.replace(KID_ID, (id) => this.pseudonym(id));
    if (this.places.data) result = result.split(this.places.data).join('<data>');
    if (this.places.home) result = result.split(this.places.home).join('~');
    for (const secret of SECRETS)
      result = result.replace(secret, (match, name?: string, between?: string) =>
        typeof name === 'string' && typeof between === 'string' ? `${name}${between}[secret]` : '[secret]',
      );
    return result;
  }
}
