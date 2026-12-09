// mathShell.test.ts – Claude may run the skills' Python scripts only in the sandbox (src/main/mathShell.ts, claude.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mathShell, SYSTEM_READ } from "../src/main/infrastructure/claude/mathShell.ts";
import { commonArgs } from "../src/main/infrastructure/claude/claude.ts";

const python = { venv: "/cfg/python", readable: ["/cfg/python", "/base"] };
const skill = "/data/claude-plugin/skills/solve-math-rigorously";

test("mathShell: Bash only for the scripts, in a sandbox that reads only what is on its list", () => {
  const shell = mathShell(python, [skill], "/data/claude-plugin", "/data/kids/levin", "darwin")!;
  assert.deepEqual(shell.tools, ["Bash"]);
  assert.deepEqual(shell.allowed, [`Bash("${skill}/.venv/bin/python3" "${skill}/scripts/*)`]);
  assert.deepEqual(shell.sandbox, {
    enabled: true, autoAllowBashIfSandboxed: false, allowUnsandboxedCommands: false,
    filesystem: {
      denyRead: ["/"], allowRead: [...SYSTEM_READ, "/data/claude-plugin", "/data/kids/levin", shell.scratch, "/cfg/python", "/base"],
      denyWrite: ["/data", "/data/kids/levin"], allowWrite: [shell.scratch], // the kid's data files stay untouched
    },
  });
  assert.ok(!shell.scratch.startsWith("/data/kids/levin")); // denyWrite would win inside the kid's folder
  assert.ok(!SYSTEM_READ.some((p) => p === "/Users" || p === "/Volumes" || p.startsWith("/private/var/folders") || p.startsWith("/private/tmp")));
  assert.equal(shell.env.MPLCONFIGDIR, path.join(shell.scratch, ".matplotlib")); // the home folder is closed
  assert.match(shell.note, /may not write in the current folder/);
  assert.match(shell.note, /solve-math-rigorously\/scripts\/<script>\.py/);
});

test("mathShell: a data folder with a space: rule and note quote the paths the same way", () => {
  const spaced = "/Users/x/Mobile Documents/Ibis/claude-plugin/skills/solve-math-rigorously";
  const shell = mathShell(python, [spaced], "/p", "/k", "darwin")!;
  const command = `"${spaced}/.venv/bin/python3" "${spaced}/scripts/`;
  assert.deepEqual(shell.allowed, [`Bash(${command}*)`]);
  assert.ok(shell.note.includes(`${command}<script>.py" <arguments>`));
});

test("mathShell: nothing without Python, without scripts or on Windows", () => {
  assert.equal(mathShell(null, [skill], "/p", "/k", "darwin"), null);
  assert.equal(mathShell(python, [], "/p", "/k", "darwin"), null);
  assert.equal(mathShell(python, [skill], "/p", "/k", "win32"), null);
  assert.equal(mathShell(python, [skill], "/p", "/k", "linux"), null); // the sandbox was only tested on macOS
});

test("commonArgs: jobs without skills never get Bash, and no sandbox settings", () => {
  const args = commonArgs([], [], "/k", "Draw.", python);
  assert.equal(args[args.indexOf("--tools") + 1], "");
  assert.ok(!args.includes("--allowedTools"));
  assert.equal(args[args.indexOf("--settings") + 1], JSON.stringify({ disableAllHooks: true }));
  assert.equal(args[args.indexOf("--system-prompt") + 1], "Draw.");
});
