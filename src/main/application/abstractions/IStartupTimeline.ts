import type { LogFields } from './ILogger.ts';

export const RENDERER_STARTUP_MARKS = ['firstPaint', 'dataLoaded'] as const;
export type RendererStartupMark = (typeof RENDERER_STARTUP_MARKS)[number];

export interface IStartupTimeline {
  mark(event: string, fields?: LogFields): void;
}
