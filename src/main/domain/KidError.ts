// KidError.ts – Who reads an error decides its language.
//
// A KidError is a message for the kid or the parents: German (Swiss spelling), friendly, and it says what
// to do. Throw it for everything a person can cause in the app (a date in the past, a topic deleted on the
// other page …). Ibis reads it too when its tool hits the same rule, and passes it on in its own words.
// Every other error is a mistake of the program or a wrong input from Claude: English, for Claude's tools
// and the log. The window never shows those: it shows FALLBACK (presentation/ipc/errors.ts).
// forKid is set on every KidError, so the entry points tell it apart without importing the domain.
export class KidError extends Error {
  readonly forKid = true;
}

export const FALLBACK = "Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals.";

// The message a person may read: a KidError's own, else FALLBACK (for a failed job in the inbox).
export const messageFor = (e: unknown): string => (e instanceof KidError ? e.message : FALLBACK);
