export type AgentModelChoice = { id: string; label: string; hint: string };

export const CLAUDE_DEFAULT_MODEL = 'sonnet';

export const CLAUDE_MODELS: readonly AgentModelChoice[] = [
  { id: 'sonnet', label: 'Sonnet', hint: 'empfohlen: schnell und gut' },
  { id: 'opus', label: 'Opus', hint: 'gründlicher, aber langsamer und teurer' },
  { id: 'haiku', label: 'Haiku', hint: 'am schnellsten, für einfache Aufgaben' },
];
