export class RuleError extends Error {
  readonly forKid: string;

  constructor(forKid: string, forClaude: string) {
    super(forClaude);
    this.forKid = forKid;
  }
}
