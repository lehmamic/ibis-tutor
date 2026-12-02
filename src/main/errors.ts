// errors.ts – Who reads an error decides its language.
//
// A KidError is a message for the kid or the parents: German (Swiss spelling), friendly, and it says what
// to do. Throw it for everything a person can cause in the app (a date in the past, a topic deleted on the
// other page …). Ibis reads it too when its tool hits the same rule, and passes it on in its own words.
// Every other error is a mistake of the program or a wrong input from Claude: English, for Claude's tools
// and the log. The window never shows those: it shows FALLBACK (see index.ts, handle).
export class KidError extends Error {}

export const FALLBACK = "Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals.";

// The message the window shows for an error.
export const forKid = (e: unknown): string => (e instanceof KidError ? e.message : FALLBACK);
