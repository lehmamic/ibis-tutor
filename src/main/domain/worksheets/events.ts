// events.ts – Worksheets the kid makes by hand. Raised by the entry point until worksheets move into the layers (CA 8).
import type { DomainEvent } from "../DomainEvent.ts";

export interface WorksheetMade extends DomainEvent {
  type: "WorksheetMade";
  sheetId: string;
  code: string;
  title: string;
  stepId?: string;
}

export type WorksheetEvent = WorksheetMade;
