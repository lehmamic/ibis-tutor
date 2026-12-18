import type { IAgentWording, SkillName } from '../../../application/abstractions/IAgentWording.ts';

export const antigravityWording: IAgentWording = {
  skill: (name: SkillName) => name,
  jsonOnly: 'with JSON only',
};
