// plugin.ts – Ibis Studio brings its own skills for Claude Code.
//
// The skills live in the folder claude-plugin/ of this project (a Claude Code plugin called "ibis").
// At every start we copy them into the data folder and give that folder to every Claude job with
// --plugin-dir. So Claude always has the skills that fit this version of the app, and nothing
// has to be installed on the computer (same idea as Magpie).
//   ibis:material               read photos and PDFs, make exercises
//   ibis:practice-session       lead a practice session through the ibis MCP tools
//   ibis:teach                  how to teach (retrieval, spacing, zone of proximal development)
//   ibis:solve-math-rigorously  solve and check maths, child-friendly explanations

import fs from "node:fs/promises";
import path from "node:path";

let installed: string | null = null;

export async function installPlugin(appRoot: string, home: string): Promise<string> {
  const target = path.join(home, "claude-plugin");
  await fs.rm(target, { recursive: true, force: true }); // old skills must not stay behind
  await fs.cp(path.join(appRoot, "claude-plugin"), target, { recursive: true });
  await fs.rm(path.join(home, ".claude", "skills"), { recursive: true, force: true }); // where older versions put the skills
  installed = target;
  return target;
}

// The folder Claude gets with --plugin-dir, or null if the copy failed.
export const pluginDir = (): string | null => installed;
