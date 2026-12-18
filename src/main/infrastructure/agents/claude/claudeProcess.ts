import type { SpawnError } from '../shared/agentProcess.ts';
import { failureOf } from './failureOf.ts';

export { endProcess, FORCE_KILL_AFTER_MS } from '../shared/agentProcess.ts';

export const CLAUDE_COMMAND = 'claude';
const NOT_INSTALLED = 'Claude Code ist nicht installiert.';
const NOT_STARTING = 'Claude Code startet nicht.';

export const startFailureText = (spawnError: SpawnError): string =>
  failureOf({ spawnError }) === 'notFound' ? NOT_INSTALLED : NOT_STARTING;
