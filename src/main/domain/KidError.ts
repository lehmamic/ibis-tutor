export class KidError extends Error {
  // Why forKid: the entry points tell a KidError apart without importing the domain.
  readonly forKid = true;
}

export const FALLBACK = 'Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals.';

export const messageFor = (e: unknown): string => (e instanceof KidError ? e.message : FALLBACK);
