export type IbisEvent = { at: string; text: string };

export interface IIbisEvents {
  // Why it takes them: each event is news for exactly one conversation of Ibis.
  take(kidId: string): Promise<IbisEvent[]>;
}
