import { z } from 'zod';

import {
  type ISkillScripts,
  SCRIPT_NAME,
  SKILL_NAME,
  type SkillScriptResult,
} from '../../abstractions/ISkillScripts.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';

export const SKILL_SCRIPT_LIMITS = { args: 32, arg: 1000 };

export const runSkillScriptArgs = {
  skill: z
    .string()
    .regex(SKILL_NAME, 'skill is the folder name of a skill, like solve-math-rigorously')
    .describe('The folder name of the skill, for example solve-math-rigorously.'),
  script: z
    .string()
    .regex(SCRIPT_NAME, 'script is a file name in the scripts/ folder of the skill')
    .describe('The file name in the scripts/ folder of the skill, for example math_verify.py.'),
  args: z
    .array(
      z
        .string()
        .max(SKILL_SCRIPT_LIMITS.arg)
        .refine((a) => !a.includes('\0'), 'an argument must not hold a NUL byte'),
    )
    .max(SKILL_SCRIPT_LIMITS.args)
    .default([])
    .describe('The arguments, one string per argument, without shell quotes.'),
};

const schema = z.object({ kidId, token, ...runSkillScriptArgs });
type Input = z.output<typeof schema>;

export type ScriptOutput = { text: string; images: { data: string; mimeType: string }[] };

export const RunSkillScriptQuery = defineQuery<ScriptOutput>()('RunSkillScript', schema);

export type SkillDeps = { scripts: ISkillScripts };

export function scriptReport(result: SkillScriptResult): string {
  return [
    result.timedOut ? 'The script was stopped: it ran too long.' : `Exit code: ${result.exitCode}`,
    `stdout:\n${result.stdout}`,
    ...(result.stderr ? [`stderr:\n${result.stderr}`] : []),
    ...(result.files.length ? [`Files written:\n${result.files.join('\n')}`] : []),
    ...(result.images.length ? [`The images below are, in order: ${result.images.map((i) => i.file).join(', ')}`] : []),
  ].join('\n\n');
}

export class RunSkillScriptQueryHandler implements RequestHandler<Input, ScriptOutput> {
  private readonly deps: SkillDeps;

  constructor(deps: SkillDeps) {
    this.deps = deps;
  }

  async handle({ kidId, skill, script, args }: Input): Promise<ScriptOutput> {
    const result = await this.deps.scripts.run({ kidId, skill, script, args });
    return {
      text: scriptReport(result),
      images: result.images.map(({ data, mimeType }) => ({ data, mimeType })),
    };
  }
}
