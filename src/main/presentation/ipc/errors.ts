// errors.ts – The message the window shows for an error: a KidError's own (it carries forKid, see
// domain/KidError.ts), else FALLBACK. The other errors go to the log.
export const FALLBACK = 'Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals.';

export const isKidError = (e: unknown): e is Error => e instanceof Error && (e as { forKid?: unknown }).forKid === true;

export const forKid = (e: unknown): string => (isKidError(e) ? e.message : FALLBACK);
