// KidError.ts – Who reads an error decides its language.
//
// A KidError is a message for the kid or the parents: German (Swiss spelling), friendly, and it says what
// to do. Throw it for everything a person can cause in the app (a date in the past, a topic deleted on the
// other page …). Ibis reads it too when its tool hits the same rule, and passes it on in its own words.
// Every other error is a mistake of the program or a wrong input from Claude: English, for Claude's tools
// and the log. The window never shows those: it shows FALLBACK (see errors.ts).
export class KidError extends Error {}
