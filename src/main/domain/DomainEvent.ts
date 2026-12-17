export interface DomainEvent {
  readonly type: string;
}

// Why one limit: the event file cuts a longer text, so texts written for it are built to fit.
export const EVENT_TEXT_CHARS = 300;
