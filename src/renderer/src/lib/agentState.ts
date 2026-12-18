import { resetText } from '../../../shared/contracts/dates.ts';
import { type AgentTool, type AgentToolState, type ToolsView } from '../../../shared/views/setup.ts';
import { limitText } from './quotaText.ts';

export const agentIn = (view: ToolsView | null, id: string | undefined): AgentTool | undefined =>
  view?.agents.find((agent) => agent.id === id);

export const activeAgentOf = (view: ToolsView | null): AgentTool | undefined => agentIn(view, view?.active);

export const agentsChecked = (view: ToolsView): boolean => view.agents.every((agent) => agent.state !== 'checking');

export const agentNotReady = (agent: AgentTool | undefined): boolean =>
  !!agent && agent.state !== 'ready' && agent.state !== 'checking';

export const canAnswer = (view: ToolsView | null): boolean =>
  activeAgentOf(view)?.state === 'ready' && !view?.usedUpUntil;

export const pauseText = (view: ToolsView | null): string | null =>
  view?.usedUpUntil
    ? `Ibis macht eine Pause: Das Kontingent ist aufgebraucht, neu ab ${resetText(view.usedUpUntil)}.`
    : null;

export function limitNote(agent: AgentTool, view: ToolsView): string | null {
  if (!agent.limit) return null;
  const standIn = agent.limit.level === 'exhausted' && !view.usedUpUntil ? activeAgentOf(view) : undefined;
  return limitText(agent.limit) + (standIn && standIn.id !== agent.id ? ` Bis dahin arbeitet ${standIn.label}.` : '');
}

export function agentProblem(agent: AgentTool | undefined): string | null {
  if (agent?.state === 'missing') return `${agent.program} ist auf diesem Computer nicht installiert.`;
  if (agent?.state === 'tooOld') return `${agent.program} ist zu alt (Version ${agent.version}).`;
  if (agent?.state === 'loggedOut') return `${agent.program} ist nicht angemeldet.`;
  return null;
}

const STATE_LABELS: Record<AgentToolState, string> = {
  checking: 'Wird geprüft …',
  missing: 'Nicht installiert',
  tooOld: 'Zu alt',
  loggedOut: 'Installiert, nicht angemeldet',
  ready: 'Bereit',
};

export const agentStateLabel = (state: AgentToolState): string => STATE_LABELS[state];

export function agentStateText({ state, version }: AgentTool): string {
  const showsVersion = version && state !== 'checking' && state !== 'missing';
  return agentStateLabel(state) + (showsVersion ? `, Version ${version}` : '');
}
