import type { DomainEvent } from '../DomainEvent.ts';

export interface ProfileChanged extends DomainEvent {
  type: 'ProfileChanged';
  nickname?: string;
  grade?: string;
  about?: string;
  // Why kept: events.jsonl from before 1.0.0-alpha.6 holds the old name of `about`.
  goal?: string;
  maxMinutes?: number;
  age?: number;
}

export interface KidWroteWhileAway extends DomainEvent {
  type: 'KidWroteWhileAway';
  text: string;
}

export type KidEvent = ProfileChanged | KidWroteWhileAway;
