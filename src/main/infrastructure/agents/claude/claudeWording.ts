import type { IAgentWording, SkillName } from '../../../application/abstractions/IAgentWording.ts';

const PLUGIN = 'ibis';

export const claudeWording: IAgentWording = {
  skill: (name: SkillName) => `${PLUGIN}:${name}`,
  jsonOnly: 'with JSON only',
};
