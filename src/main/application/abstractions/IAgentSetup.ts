import type { AgentUsage } from '../../../shared/views/setup.ts';
import type { AgentState } from '../../domain/agents/agentState.ts';
import type { AgentModelChoice } from '../../domain/agents/claudeModels.ts';
import type { AgentEffort, AgentId } from '../../domain/agents/types.ts';

export type { AgentModelChoice };

export type AgentDetection = {
  state: Exclude<AgentState, 'checking'>;
  version?: string;
  account?: string;
  loginUnknown?: boolean;
  path?: string;
  problem?: string;
};

export type AgentCommand = { cmd: string; args: string[]; env?: Record<string, string> };

export type AgentStep = { command: AgentCommand; typed: string };

export type AgentUpdate = { command: AgentCommand | null; typed: string };

export interface IAgentSetup {
  readonly id: AgentId;
  readonly label: string;
  readonly program: string;
  readonly minVersion: string;
  readonly defaultModel: string;
  readonly fixedModel: string | null;
  readonly efforts: readonly AgentEffort[];
  models(): Promise<AgentModelChoice[]>;
  detect(): Promise<AgentDetection>;
  installStep(): AgentStep;
  updateStep(path?: string): AgentUpdate;
  loginStep(withCode: boolean): AgentStep;
  loginUrl(output: string): string | undefined;
  codeWanted(output: string): boolean;
  validCode(code: string): boolean;
  usage?(): Promise<AgentUsage>;
}
