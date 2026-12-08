// events.ts – What happens to a kid's profile and practice outside a plan. The event log turns each into one
// English sentence for Ibis. Raised by the entry points until the profile and practice move into the layers (CA 7/8).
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

export interface PracticedAlone extends DomainEvent {
  type: "PracticedAlone";
  right: number;
  total: number;
  mode: "flashcards" | "mixed";
  subjectName: string;
  // What it covered, in words ("" is the whole subject).
  covers: string;
}

export type KidEvent = ProfileChanged | PracticedAlone;
