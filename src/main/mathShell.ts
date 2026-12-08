// mathShell.ts – Claude may run the Python scripts of the skills, and nothing else.
//
// solve-math-rigorously checks its maths with scripts (sympy, numpy, matplotlib). For that Claude gets the tool Bash,
// but only like this:
//  • Permission rules allow only «<skill>/.venv/bin/python3 <skill>/scripts/…». Claude Code refuses every other
//    command (in -p mode nobody can say yes).
//  • Claude Code's sandbox (macOS: Seatbelt) runs every command: no internet, no writing in the kid's folder
//    (its files are the kid's data), writing only in a scratch folder outside it (pictures of graphs), reading in
//    the home folder only where Python, the skills and the kid's folder are.
//    This matters because the scripts read formulas with sympy, and that can run Python code. A formula written
//    into uploaded material must not be able to reach the parents' files or the internet.
//  • allowUnsandboxedCommands: false, so Claude cannot ask to leave the sandbox.
// Only when the app's Python folder is ready and Claude Code is new enough (tools.ts), and only on macOS
// (Linux would need bubblewrap, Windows has no sandbox: we tested only macOS).

import os from "node:os";
import path from "node:path";
import type { MathPython } from "./tools.ts";

export type MathShell = {
  tools: string[];          // add to --tools
  allowed: string[];        // add to --allowedTools
  sandbox: object;          // the "sandbox" part of --settings
  note: string;             // add to the instructions: how to run the scripts
  scratch: string;          // the only folder the scripts may write in (made by claude.ts, given to Claude with --add-dir)
};

// The scratch folder of a kid: in the computer's temp folder, never in the data folder.
export const scratchFolder = (folder: string) => path.join(os.tmpdir(), "ibis-tutor-math", path.basename(folder));

// python: the venv once it is ready. skills: skill folders (in the data folder) with Python scripts.
export function mathShell(python: MathPython | null, skills: string[], plugin: string | null, folder: string, platform: NodeJS.Platform = process.platform, scratch = scratchFolder(folder)): MathShell | null {
  if (!python || !plugin || !skills.length || platform !== "darwin") return null;
  // Always in double quotes: the data folder may have a space in its path. Claude Code compares the command as text,
  // so the rule and the note must quote the same way.
  const commands = skills.map((dir) => `"${path.join(dir, ".venv", "bin", "python3")}" "${path.join(dir, "scripts")}/`);
  return {
    tools: ["Bash"],
    allowed: commands.map((c) => `Bash(${c}*)`),
    sandbox: {
      enabled: true,
      autoAllowBashIfSandboxed: false,  // the permission rules above still decide what runs
      allowUnsandboxedCommands: false,  // no way out of the sandbox
      // denyWrite wins over allowWrite, so the scratch folder must be outside the kid's folder.
      // The data folder (parents.json, other kids) is closed too, also when it is not in the home folder.
      // allowRead wins over denyRead: the skills and this kid's folder stay readable.
      // Closed for reading: all users' folders and external drives (old copies of the data folder, other people's
      // files), the data folder wherever it is, and the scratch folders of the other kids.
      filesystem: { denyRead: ["~/", "/Users", "/Volumes", path.dirname(plugin), path.dirname(scratch)], allowRead: [plugin, folder, scratch, ...python.readable], denyWrite: [path.dirname(plugin), folder], allowWrite: [scratch] }, // the whole data folder: the skills every kid uses, too
    },
    note: [
      "You may run the Python scripts of the skills with Bash, and nothing else. Write the command like this, with full paths:",
      ...commands.map((c) => `  ${c}<script>.py" <arguments>`),
      "Keep the double quotes around both paths exactly like this. One script per call: no cd, no pipes, no other programs. There is no internet.",
      `The scripts may not write in the current folder. Save files (for example pictures) only in "${scratch}".`,
    ].join("\n"),
    scratch,
  };
}
