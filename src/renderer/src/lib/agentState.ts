import { type AgentTool, type ToolsView } from '../../../shared/views/setup.ts';

export const agentIn = (view: ToolsView | null, id: string | undefined): AgentTool | undefined =>
  view?.agents.find((agent) => agent.id === id);

export const activeAgentOf = (view: ToolsView | null): AgentTool | undefined => agentIn(view, view?.active);

export const agentsChecked = (view: ToolsView): boolean => view.agents.every((agent) => agent.state !== 'checking');

export const agentNotReady = (agent: AgentTool | undefined): boolean =>
  !!agent && agent.state !== 'ready' && agent.state !== 'checking';

export function agentProblem(agent: AgentTool | undefined): string | null {
  if (agent?.state === 'missing') return `${agent.program} ist auf diesem Computer nicht installiert.`;
  if (agent?.state === 'tooOld') return `${agent.program} ist zu alt (Version ${agent.version}).`;
  if (agent?.state === 'loggedOut') return `${agent.program} ist nicht angemeldet.`;
  return null;
}

export function agentStateText(agent: AgentTool): string {
  const version = agent.version ? `, Version ${agent.version}` : '';
  if (agent.state === 'checking') return 'Wird geprüft …';
  if (agent.state === 'missing') return 'Nicht installiert';
  if (agent.state === 'tooOld') return `Zu alt${version}`;
  if (agent.state === 'loggedOut') return `Installiert, nicht angemeldet${version}`;
  return `Bereit${version}`;
}
