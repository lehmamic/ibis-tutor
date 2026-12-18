import type { CallSettings, LoggedAgent } from '../shared/agentCallLog.ts';
import type { AgyEffort } from './agyArgs.ts';
import { modelOfInit } from './agyEvents.ts';

export type AgyCallSettings = CallSettings & { model: string; effort?: AgyEffort };

export const ANTIGRAVITY: LoggedAgent = { agent: 'antigravity', modelOf: modelOfInit };
