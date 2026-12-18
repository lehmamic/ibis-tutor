import { findProgram, type ProgramFile } from '../shared/programFile.ts';

// Why: --no-server exists only from this version on, and no older one was tested.
export const MIN_AGY_VERSION = '1.6.0';

export type AgyProgram = ProgramFile;

const AGY_COMMAND = 'agy';

export const findAgy = (searchPath?: string, home?: string): AgyProgram | null =>
  findProgram(AGY_COMMAND, searchPath, home);
