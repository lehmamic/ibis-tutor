import type { AgentDetection } from '../../application/abstractions/IAgentSetup.ts';
import { isOlderThan } from '../../domain/agents/agentVersion.ts';
import { stripAnsi } from '../system/stripAnsi.ts';
import { CHECK_TIMEOUT_MS, type Programs } from './programs.ts';

const PROBLEM_CHARS = 200;

export type ProgramCheck = { name: string; minVersion: string; env?: Record<string, string> };
export type Found = { version?: string; path?: string };

export async function detectProgram(
  programs: Programs,
  { name, minVersion, env }: ProgramCheck,
  login: (found: Found) => Promise<AgentDetection>,
): Promise<AgentDetection> {
  const answer = await programs.run(name, ['--version'], CHECK_TIMEOUT_MS, env);
  if (answer.missing) return { state: 'missing' };
  if (answer.code !== 0) {
    const problem = stripAnsi(answer.err || answer.out).trim();
    return { state: 'missing', problem: problem.slice(0, PROBLEM_CHARS) || `${name} --version: ${answer.code}` };
  }
  const version = /\d+\.\d+\.\d+\S*/.exec(answer.out)?.[0];
  const path = programs.which(name);
  const found: Found = { ...(version ? { version } : {}), ...(path ? { path } : {}) };
  return isOlderThan(version, minVersion) ? { state: 'tooOld', ...found } : login(found);
}
