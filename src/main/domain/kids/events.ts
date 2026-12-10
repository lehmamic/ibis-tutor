// events.ts – What happens to a kid's profile outside a plan, and what the kid wrote while Ibis was not there. The
// event log turns each into one English sentence for Ibis. A practice tells its own events (domain/practice).
import type { DomainEvent } from '../DomainEvent.ts';

// Only the fields that changed (Ibis plans with them).
export interface ProfileChanged extends DomainEvent {
  type: 'ProfileChanged';
  nickname?: string;
  grade?: string;
  goal?: string;
  maxMinutes?: number;
  age?: number;
}

// Claude was not there (or a talk ended before Ibis answered): what the kid wrote, for the next talk.
export interface KidWroteWhileAway extends DomainEvent {
  type: 'KidWroteWhileAway';
  text: string;
}

export type KidEvent = ProfileChanged | KidWroteWhileAway;
