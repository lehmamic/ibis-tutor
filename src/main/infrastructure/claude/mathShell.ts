// mathShell.ts – Claude may run the Python scripts of the skills, and nothing else.
//
// solve-math-rigorously checks its maths with scripts (sympy, numpy, matplotlib). For that Claude gets the tool Bash,
// but only like this:
//  • Permission rules allow only «<skill>/.venv/bin/python3 <skill>/scripts/…». Claude Code refuses every other
//    command (in -p mode nobody can say yes).
//  • Claude Code's sandbox (macOS: Seatbelt) runs every command: no internet, writing only in a scratch folder
//    (pictures of graphs), and reading only what is on a short list: the system, Python, the skills, the kid's
//    folder and the scratch folder. Everything else is closed (an allow-list, not a list of closed places).
//    This matters because the scripts read formulas with sympy, and that can run Python code. A formula written
//    into uploaded material must not be able to reach the parents' files or the internet.
//  • allowUnsandboxedCommands: false, so Claude cannot ask to leave the sandbox.
// Only when the app's Python folder is ready and Claude Code is new enough (tools.ts), and only on macOS
// (Linux would need bubblewrap, Windows has no sandbox: we tested only macOS).

import { realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { MathPython } from '../setup/tools.ts';

export type MathShell = {
  tools: string[]; // add to --tools
  allowed: string[]; // add to --allowedTools
  sandbox: object; // the "sandbox" part of --settings
  env: Record<string, string>; // the "env" part of --settings (for the commands Claude runs)
  note: string; // add to the instructions: how to run the scripts
  scratch: string; // the only folder the scripts may write in (made by claude.ts, given to Claude with --add-dir)
};

// The sandbox compares real paths: /var/folders/… is really /private/var/folders/…, so links are resolved first.
const real = (p: string) => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

// The scratch folder of a kid: in the computer's temp folder, never in the data folder.
export const scratchFolder = (folder: string) => path.join(real(os.tmpdir()), 'ibis-tutor-math', path.basename(folder));

// What Python needs to run, besides its own folders: the system, and where Homebrew, python.org and Apple put Python.
// No user folders (/Users), no drives (/Volumes), no temp folders.
export const SYSTEM_READ = [
  '/System',
  '/usr',
  '/bin',
  '/sbin',
  '/dev',
  '/private/etc',
  '/etc',
  '/private/var/db',
  '/Library/Fonts',
  '/Library/Frameworks',
  '/Library/Developer/CommandLineTools',
  '/opt/homebrew',
];

// python: the venv once it is ready. skills: skill folders (in the data folder) with Python scripts.
export function mathShell(
  python: MathPython | null,
  skills: string[],
  plugin: string | null,
  folder: string,
  platform: NodeJS.Platform = process.platform,
  scratch = scratchFolder(folder),
): MathShell | null {
  if (!python || !plugin || !skills.length || platform !== 'darwin') return null;
  // Always in double quotes: the data folder may have a space in its path. Claude Code compares the command as text,
  // so the rule and the note must quote the same way.
  const [data, kid, skillsDir] = [real(path.dirname(plugin)), real(folder), real(plugin)];
  const commands = skills.map((dir) => `"${path.join(dir, '.venv', 'bin', 'python3')}" "${path.join(dir, 'scripts')}/`);
  return {
    tools: ['Bash'],
    allowed: commands.map((c) => `Bash(${c}*)`),
    sandbox: {
      enabled: true,
      autoAllowBashIfSandboxed: false, // the permission rules above still decide what runs
      allowUnsandboxedCommands: false, // no way out of the sandbox
      // Reading: everything is closed, allowRead opens the list (allowRead wins over denyRead).
      // Writing: Claude Code would allow the kid's folder and the skills (--add-dir), so the whole data folder is
      // closed (denyWrite wins over allowWrite, so the scratch folder must be outside it).
      filesystem: {
        denyRead: ['/'],
        allowRead: [...SYSTEM_READ, skillsDir, kid, scratch, ...python.readable.map(real)],
        denyWrite: [data, kid],
        allowWrite: [scratch],
      },
    },
    // matplotlib and fontconfig keep a cache in the home folder; it is closed, so they keep it in the scratch folder.
    env: { MPLCONFIGDIR: path.join(scratch, '.matplotlib'), XDG_CACHE_HOME: path.join(scratch, '.cache') },
    note: [
      'You may run the Python scripts of the skills with Bash, and nothing else. Write the command like this, with full paths:',
      ...commands.map((c) => `  ${c}<script>.py" <arguments>`),
      'Keep the double quotes around both paths exactly like this. One script per call: no cd, no pipes, no other programs. There is no internet.',
      `The scripts may not write in the current folder. Save files (for example pictures) only in "${scratch}".`,
      "After a script the sandbox may add a line «zsh: operation not permitted: /tmp/claude-…/cwd-…» and the exit code 1. That line is not from the script: read the script's own output above it.",
    ].join('\n'),
    scratch,
  };
}
