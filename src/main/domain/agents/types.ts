export const AGENT_IDS = ['claude', 'antigravity', 'codex'] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export const AGENT_EFFORTS = ['low', 'normal', 'high'] as const;
export type AgentEffort = (typeof AGENT_EFFORTS)[number];

export type AgentSettings = { id: AgentId; enabled: boolean; model?: string; effort?: AgentEffort; jobs?: boolean };
