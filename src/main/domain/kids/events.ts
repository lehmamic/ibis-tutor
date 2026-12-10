import type { DomainEvent } from '../DomainEvent.ts';

export interface ProfileChanged extends DomainEvent {
  type: 'ProfileChanged';
  nickname?: string;
  grade?: string;
  goal?: string;
  maxMinutes?: number;
  age?: number;
}

export interface KidWroteWhileAway extends DomainEvent {
  type: 'KidWroteWhileAway';
  text: string;
}

export type KidEvent = ProfileChanged | KidWroteWhileAway;
