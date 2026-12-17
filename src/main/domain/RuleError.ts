export class RuleError extends Error {
  readonly forKid: string;

  constructor(forKid: string, forAgent: string) {
    super(forAgent);
    this.forKid = forKid;
  }
}
