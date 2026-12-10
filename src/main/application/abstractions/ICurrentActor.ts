export type Actor = 'kid' | 'ibis' | 'app';

export interface ICurrentActor {
  readonly actor: Actor;
  parentsPresent(): boolean;
  keepParentsPresent(): void;
}
