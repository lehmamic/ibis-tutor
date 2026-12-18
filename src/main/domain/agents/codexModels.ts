import type { AgentModelChoice } from './claudeModels.ts';

export const CODEX_DEFAULT_MODEL = 'gpt-6.2-sol';

export const CODEX_MODELS: readonly AgentModelChoice[] = [
  { id: CODEX_DEFAULT_MODEL, label: 'GPT-6.2-Sol', hint: '' },
  { id: 'gpt-6.3-astra', label: 'GPT-6.3-Astra', hint: '' },
  { id: 'gpt-6-luna', label: 'GPT-6-Luna', hint: '' },
];
