export type IbisEvent = { at: string; text: string };

export interface IIbisEvents {
  // Why peek and drop: each event is news for exactly one conversation of Ibis, but it is removed only after the
  // conversation got it, so a lost tool answer or a crash shows it again instead of losing it.
  peek(kidId: string): Promise<IbisEvent[]>;
  drop(kidId: string, events: IbisEvent[]): Promise<void>;
}
