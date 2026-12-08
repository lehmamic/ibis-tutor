// ICurrentActor.ts – Who sent the request that runs right now: the kid (or a parent) at the window, Ibis
// (Claude through its tools) or the app itself (a practice ticks off its step). The entry point sets it.
export type Actor = "kid" | "ibis" | "app";

export interface ICurrentActor {
  readonly actor: Actor;
  // The parents' lock is open: the password was given lately, or the app is in the adults mode.
  parentsPresent(): boolean;
  // A parents' action keeps the lock open a while longer.
  keepParentsPresent(): void;
}
