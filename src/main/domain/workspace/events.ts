import type { DomainEvent } from '../DomainEvent.ts';
import type { ConfirmedBy, MissionParts, SheetFeedbackReason } from './types.ts';

export interface MissionConfirmed extends DomainEvent {
  type: 'MissionConfirmed';
  subject: string;
  before?: MissionParts;
  after: MissionParts;
  by: ConfirmedBy;
  at: string;
}

type SheetFeedbackNews = {
  noteId: string;
  reason: SheetFeedbackReason;
  code: string;
  sheetId: string;
  n?: number;
  subject?: string;
  topicId?: string;
};

export interface SheetFeedbackGiven extends DomainEvent, SheetFeedbackNews {
  type: 'SheetFeedbackGiven';
  text: string;
}

export interface SheetFeedbackChanged extends DomainEvent, SheetFeedbackNews {
  type: 'SheetFeedbackChanged';
  text: string;
}

export interface SheetFeedbackRemoved extends DomainEvent, SheetFeedbackNews {
  type: 'SheetFeedbackRemoved';
}

export type WorkspaceEvent = MissionConfirmed | SheetFeedbackGiven | SheetFeedbackChanged | SheetFeedbackRemoved;
