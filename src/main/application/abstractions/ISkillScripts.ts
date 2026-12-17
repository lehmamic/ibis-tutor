export const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const SCRIPT_NAME = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}\.py$/;

export type SkillScriptOrder = { kidId: string; skill: string; script: string; args: readonly string[] };

export type SkillScriptImage = { file: string; data: string; mimeType: 'image/png' | 'image/jpeg' };

export type SkillScriptResult = {
  exitCode: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  files: string[];
  images: SkillScriptImage[];
};

export interface ISkillScripts {
  available(): boolean;
  scratch(kidId: string): string;
  run(order: SkillScriptOrder): Promise<SkillScriptResult>;
}
