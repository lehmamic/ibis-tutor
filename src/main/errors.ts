// errors.ts – The message the window shows for an error. KidError itself lives in the domain.
import { KidError } from "./domain/KidError.ts";

export { KidError };

export const FALLBACK = "Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals.";

// The message the window shows for an error.
export const forKid = (e: unknown): string => (e instanceof KidError ? e.message : FALLBACK);
