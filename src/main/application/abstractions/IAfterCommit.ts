export type AfterCommitStep = () => void | Promise<void>;

// Why: Ibis' panel and conversation may only hear about a practice that ended or started once it is saved; a failed
// save must leave them as they were.
export interface IAfterCommit {
  run(kidId: string, step: AfterCommitStep): Promise<void>;
}

export interface IAfterCommitSteps {
  flush(kidId: string): Promise<void>;
}
