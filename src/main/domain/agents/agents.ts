import { AGENT_EFFORTS, AGENT_IDS, type AgentEffort, type AgentId, type AgentSettings } from './types.ts';

export const isAgentId = (id: unknown): id is AgentId => AGENT_IDS.includes(id as AgentId);
export const isAgentEffort = (e: unknown): e is AgentEffort => AGENT_EFFORTS.includes(e as AgentEffort);

// Why these characters: a model name goes to a command line; agents take aliases ("sonnet"), full names
// ("claude-sonnet-5-5", "gemini-4-hydrogen-high") and brackets ("sonnet[1m]").
export const validModelName = (m: unknown): m is string =>
  typeof m === 'string' && /^[a-z0-9][a-z0-9.\-[\]]{0,59}$/i.test(m);

function cleanAgent(raw: unknown): AgentSettings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!isAgentId(r.id)) return null;
  const out: AgentSettings = { id: r.id, enabled: r.enabled !== false };
  if (validModelName(r.model)) out.model = r.model;
  if (isAgentEffort(r.effort)) out.effort = r.effort;
  if (typeof r.jobs === 'boolean') out.jobs = r.jobs;
  return out;
}

// Why a list that is never empty and always has an enabled agent: without one, no job and no conversation can run.
export function cleanAgents(raw: unknown): AgentSettings[] {
  const list: AgentSettings[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const agent = cleanAgent(item);
    if (agent && !list.some((a) => a.id === agent.id)) list.push(agent);
  }
  for (const id of AGENT_IDS) if (!list.some((a) => a.id === id)) list.push({ id, enabled: false });
  if (!list.some((a) => a.enabled)) list[0] = { ...list[0], enabled: true };
  return list;
}

export const defaultAgent = (list: AgentSettings[]): AgentSettings => {
  const clean = cleanAgents(list);
  return clean.find((a) => a.enabled) ?? clean[0];
};

export const agentOf = (list: AgentSettings[], id: AgentId): AgentSettings =>
  cleanAgents(list).find((a) => a.id === id) ?? { id, enabled: false };
