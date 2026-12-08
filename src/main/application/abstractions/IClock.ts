// IClock.ts – Today's date ("2026-12-04", local time) and the time now (ISO).
export interface IClock {
  today(): string;
  now(): string;
}
