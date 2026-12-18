import type { AgentModelChoice } from './claudeModels.ts';

export const ANTIGRAVITY_DEFAULT_MODEL = 'gemini-4-hydrogen-medium';

export const ANTIGRAVITY_MODELS: readonly AgentModelChoice[] = [
  { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low)', hint: '' },
  { id: ANTIGRAVITY_DEFAULT_MODEL, label: 'Gemini 4 Hydrogen (Medium)', hint: '' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)', hint: '' },
];
