import { scratchFolder } from '../../skills/scratch.ts';
import { RUN_SKILL_SCRIPT } from './appTools.ts';

export function scriptsNote(folder: string): string {
  return [
    `Run the Python scripts of a skill only with the Ibis tool ${RUN_SKILL_SCRIPT}: skill is the folder name of the skill (for example solve-math-rigorously), script is the file name in its scripts/ folder (for example math_verify.py), args is the list of arguments, one string per argument, without shell quotes.`,
    'A command in a skill like `.venv/bin/python3 scripts/<script>.py <arguments>` means this tool. There is no shell and no internet.',
    'Input files are paths relative to the current folder.',
    `Save files (for example pictures) only in "${scratchFolder(folder)}". The tool returns the pictures a script saved there.`,
  ].join('\n');
}

export const withScriptsNote = (instructions: string, folder: string, scripts: boolean): string =>
  scripts ? `${instructions}\n\n${scriptsNote(folder)}` : instructions;
