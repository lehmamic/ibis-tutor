export type SkillName =
  | 'companion'
  | 'practice-session'
  | 'material'
  | 'representations'
  | 'source-search'
  | 'lesson'
  | 'worksheet-check'
  | 'solve-math-rigorously';

export interface IAgentWording {
  skill(name: SkillName): string;
  readonly jsonOnly: string;
}
