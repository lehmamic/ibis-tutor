import type { DomainEvent } from '../DomainEvent.ts';
import type { MathLabel } from '../practice/types.ts';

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

export interface WorksheetChecked extends DomainEvent {
  type: 'WorksheetChecked';
  sheetId: string;
  code: string;
  right: number;
  total: number;
  unsure: number[];
  formNotes?: { n: number; note: string }[];
  step?: { id: string; title: string };
  added?: true;
}

export interface WorksheetDiagnosed extends DomainEvent {
  type: 'WorksheetDiagnosed';
  sheetId: string;
  code: string;
  found: { n: number; label: MathLabel }[];
}

export interface WorksheetReadingCorrected extends DomainEvent {
  type: 'WorksheetReadingCorrected';
  sheetId: string;
  code: string;
  n: number;
  correct: boolean;
}

export type WorksheetEvent =
  WorksheetMade | WorksheetCheckFailed | WorksheetChecked | WorksheetDiagnosed | WorksheetReadingCorrected;
