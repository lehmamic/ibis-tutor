// RuleError.ts – A broken rule that the kid and Ibis read in different words: German for the kid (it becomes a
// KidError), English for Claude, which can fix its tool call. RequestLoggingBehavior picks the text by the actor.
export class RuleError extends Error {
  readonly forKid: string;

  constructor(forKid: string, forClaude: string) {
    super(forClaude);
    this.forKid = forKid;
  }
}
