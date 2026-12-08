// events.ts – What happens to a kid's profile outside a plan. The event log turns each into one English sentence for
// Ibis. Raised by the entry points until the profile moves into the layers (CA 8). A practice tells its own events
// (domain/practice).
import type { DomainEvent } from "../DomainEvent.ts";

// Only the fields that changed (Ibis plans with them).
export interface ProfileChanged extends DomainEvent {
  type: "ProfileChanged";
  nickname?: string;
  grade?: string;
  goal?: string;
  maxMinutes?: number;
  age?: number;
}

export type KidEvent = ProfileChanged;
