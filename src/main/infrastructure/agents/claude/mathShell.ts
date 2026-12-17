import { realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { MathPython } from '../../setup/tools.ts';

export type MathShell = {
  tools: string[];
  allowed: string[];
  sandbox: object;
  env: Record<string, string>;
  note: string;
  scratch: string;
};

// Why: the sandbox compares real paths (/var/folders/… is really /private/var/folders/…), so links are resolved first.
const real = (p: string) => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

// Why: never in the data folder: denyWrite on the data folder wins over allowWrite, and kid files are the kid's data.
export const scratchFolder = (folder: string) => path.join(real(os.tmpdir()), 'ibis-tutor-math', path.basename(folder));

// Why: no user folders (/Users), drives (/Volumes) or temp folders, so a script cannot read the parents' files.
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

export function mathShell(
  python: MathPython | null,
  skills: string[],
  plugin: string | null,
  folder: string,
  platform: NodeJS.Platform = process.platform,
  scratch = scratchFolder(folder),
): MathShell | null {
  // Why: only macOS (Seatbelt) is tested; Linux would need bubblewrap and Windows has no sandbox.
  if (!python || !plugin || !skills.length || platform !== 'darwin') return null;
  // Why: double quotes because the data folder may have a space. Claude Code compares the command as text,
  // so the rule and the note must quote the same way.
  const [data, kid, skillsDir] = [real(path.dirname(plugin)), real(folder), real(plugin)];
  const commands = skills.map((dir) => `"${path.join(dir, '.venv', 'bin', 'python3')}" "${path.join(dir, 'scripts')}/`);
  return {
    tools: ['Bash'],
    allowed: commands.map((c) => `Bash(${c}*)`),
    // Why: sympy can run Python code from a formula, so a formula in uploaded material must not reach
    // the parents' files or the internet.
    sandbox: {
      enabled: true,
      // Why: the permission rules above must still decide what runs.
      autoAllowBashIfSandboxed: false,
      allowUnsandboxedCommands: false,
      // Why: allowRead wins over denyRead. --add-dir would open the kid's folder and the skills for writing, and
      // denyWrite wins over allowWrite, so the scratch folder must lie outside the data folder.
      filesystem: {
        denyRead: ['/'],
        allowRead: [...SYSTEM_READ, skillsDir, kid, scratch, ...python.readable.map(real)],
        denyWrite: [data, kid],
        allowWrite: [scratch],
      },
    },
    // Why: matplotlib and fontconfig cache in the home folder, which the sandbox closes.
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
