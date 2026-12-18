import type { AgentJobKind, AgentTestResult, AgentUsage, ToolsView } from '../../../shared/views/setup.ts';
import type { AgentId } from '../../domain/agents/types.ts';
import type { IPythonSetup } from './IPythonSetup.ts';

export interface ISetup {
  readonly python: IPythonSetup;
  view(): ToolsView;
  check(): Promise<ToolsView>;
  agentsChanged(): ToolsView;
  install(id: AgentId): ToolsView;
  update(id: AgentId): ToolsView;
  login(id: AgentId, withCode: boolean): ToolsView;
  sendCode(code: string): ToolsView;
  openLoginPage(): void;
  cancel(): ToolsView;
  terminal(id: AgentId, kind: AgentJobKind): Promise<ToolsView>;
  testCall(id: AgentId): Promise<AgentTestResult>;
  usage(id: AgentId): Promise<AgentUsage>;
}
