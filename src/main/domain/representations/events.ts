import type { DomainEvent } from '../DomainEvent.ts';

export interface RepresentationMismatchReported extends DomainEvent {
  type: 'RepresentationMismatchReported';
  taskId: string;
  jobId: string;
  by: 'kid' | 'parents';
  photo: boolean;
}

export interface RepresentationApproved extends DomainEvent {
  type: 'RepresentationApproved';
  jobId: string;
  templates: { id: string; version: number }[];
  upgraded: number;
}

export type RepresentationEvent = RepresentationMismatchReported | RepresentationApproved;
