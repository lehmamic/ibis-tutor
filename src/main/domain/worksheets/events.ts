// events.ts – Worksheets: the kid makes one by hand, and Claude's check of a returned sheet (the app).
import type { DomainEvent } from '../DomainEvent.ts';

export interface WorksheetMade extends DomainEvent {
  type: 'WorksheetMade';
  sheetId: string;
  code: string;
  title: string;
  stepId?: string;
}

export interface WorksheetCheckFailed extends DomainEvent {
  type: 'WorksheetCheckFailed';
  sheetId: string;
  code: string;
  error: string;
}

// unsure: the task numbers Claude could not read. step: the plan step it did, found by the app (ticked off now).
export interface WorksheetChecked extends DomainEvent {
  type: 'WorksheetChecked';
  sheetId: string;
  code: string;
  right: number;
  total: number;
  unsure: number[];
  step?: { id: string; title: string };
}

export type WorksheetEvent = WorksheetMade | WorksheetCheckFailed | WorksheetChecked;
