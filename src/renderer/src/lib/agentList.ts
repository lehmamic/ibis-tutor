import type { AgentView } from '../../../shared/views/settings.ts';
import type { AgentJobKind, AgentTool, AgentToolState, ToolsView } from '../../../shared/views/setup.ts';
import { agentStateLabel } from './agentState.ts';

export type AgentTone = 'good' | 'warn' | 'busy' | 'off';

export type AgentRowState = { text: string; tone: AgentTone };

export type AgentRow = {
  id: string;
  label: string;
  version?: string;
  state: AgentRowState;
  position: number;
  isDefault: boolean;
  enabled: boolean;
  runnable: boolean;
};

const JOB_TEXTS: Record<AgentJobKind, string> = {
  install: 'Wird installiert …',
  update: 'Wird aktualisiert …',
  login: 'Anmeldung läuft …',
};

const TONES: Record<AgentToolState, AgentTone> = {
  checking: 'busy',
  missing: 'off',
  tooOld: 'warn',
  loggedOut: 'warn',
  ready: 'good',
};

export function agentRowState(agent: AgentTool, { job }: ToolsView): AgentRowState {
  if (job?.running && job.kind !== 'python' && job.agentId === agent.id)
    return { text: JOB_TEXTS[job.kind], tone: 'busy' };
  if (agent.state === 'ready' && agent.limit?.level === 'exhausted')
    return { text: 'Kontingent aufgebraucht', tone: 'warn' };
  return { text: agentStateLabel(agent.state), tone: TONES[agent.state] };
}

export function agentRows(view: ToolsView, agents: AgentView[] | null): AgentRow[] {
  const settings = agents ?? [];
  const known = settings.flatMap((setting) => view.agents.filter((agent) => agent.id === setting.id));
  const unknown = view.agents.filter((agent) => !known.includes(agent));
  return [...known, ...unknown].map((agent, index) => {
    const setting = settings.find((s) => s.id === agent.id);
    return {
      id: agent.id,
      label: agent.label,
      version: agent.version,
      state: agentRowState(agent, view),
      position: index + 1,
      isDefault: !!setting?.isDefault,
      enabled: agent.runnable && !!setting?.enabled,
      runnable: agent.runnable,
    };
  });
}

export function moved<T extends { id: string }>(agents: T[], id: string, step: -1 | 1): T[] {
  const from = agents.findIndex((agent) => agent.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= agents.length) return agents;
  const next = [...agents];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
