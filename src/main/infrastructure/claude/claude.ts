// claude.ts – This is where Claude Code works in the background.
//
// The app starts the program "claude" (Claude Code) for ONE clear task and waits for the answer.
// Like in Magpie there is no open chat that may do everything:
//  • every task has a fixed instruction (system prompt),
//  • Claude only gets the tools this task needs (often none at all),
//  • Claude only works inside the kid's folder.
// If Claude Code is not installed or not logged in, the app notices and keeps working without it.
//
// There are two ways to use Claude:
//  • askClaude: one question, one answer (reading material, drawing an avatar …).
//  • startConversation: Claude stays open for a whole practice session. The app sends it
//    messages ("the kid answered …"), and Claude acts through the ibis MCP tools (see tutor/).

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { appendFile, mkdirSync } from "node:fs";
import { mathShell } from "./mathShell.ts";
import { pluginDir, scriptSkills } from "./plugin.ts";
import { claudeModel } from "../settings/settings.ts";
import type { MathPython } from "../setup/tools.ts";
import type { ClaudeAnswer } from "../../../shared/views/setup.ts";

// The app's Python folder once it is ready (index.ts sets it from tools.ts). Then jobs with skills may run their scripts.
let mathPython: MathPython | null = null;
export function setMathPython(python: MathPython | null): void { mathPython = python; }

// Settings every Claude job gets: our skills, and nothing from the computer's own Claude setup
// (no user skills, plugins, CLAUDE.md, hooks or MCP servers). A kid's session must not see a parent's work tools.
// Jobs that may use skills also get Bash for the skills' Python scripts, in a sandbox (see mathShell.ts).
export function commonArgs(tools: string[], allowed: string[], folder: string, instructions: string, python: MathPython | null = mathPython): string[] {
  const plugin = pluginDir();
  let shell = tools.includes("Skill") ? mathShell(python, scriptSkills(), plugin, folder) : null;
  // No scratch folder (disk full …): the job runs without the scripts instead of failing.
  if (shell) try { mkdirSync(shell.scratch, { recursive: true }); } catch { shell = null; }
  const allTools = [...tools, ...(shell?.tools ?? [])];
  const allAllowed = [...allowed, ...(shell?.allowed ?? [])];
  return [
    "--system-prompt", shell ? `${instructions}\n\n${shell.note}` : instructions,
    "--tools", allTools.join(","),   // "" = no tools at all
    ...(allAllowed.length ? ["--allowedTools", allAllowed.join(",")] : []),
    "--no-session-persistence",      // keep nothing afterwards
    "--strict-mcp-config",           // no other MCP servers
    "--setting-sources", "project",  // skip the user's settings, skills, plugins and CLAUDE.md
    "--settings", JSON.stringify({ disableAllHooks: true, ...(shell ? { sandbox: shell.sandbox, env: shell.env } : {}) }),
    ...(plugin ? ["--plugin-dir", plugin, "--add-dir", plugin] : []), // --add-dir: Claude may read the skills' extra files
    ...(shell ? ["--add-dir", shell.scratch] : []),                   // and the pictures the scripts made
  ];
}

type ClaudeJob = {
  instructions: string; // what Claude should do (system prompt)
  prompt: string;       // the actual question
  folder: string;       // where Claude may work
  tools?: string[];     // which tools Claude may use ([] = none)
  model?: string;       // e.g. "haiku" for quick answers (default: the model from the settings)
  timeLimitMs?: number; // more time for bigger work, e.g. many pages of one material (default: TIME_LIMIT_MS)
};

export const TIME_LIMIT_MS = 120_000; // give up after 2 minutes

export function askClaude({ instructions, prompt, folder, tools = [], model = claudeModel(), timeLimitMs = TIME_LIMIT_MS }: ClaudeJob): Promise<ClaudeAnswer> {
  return new Promise((resolve) => {
    const args = ["-p", prompt, "--output-format", "json", ...commonArgs(tools, tools, folder, instructions)];
    if (model) args.push("--model", model);

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn("claude", args, { cwd: folder, env: process.env }) as ChildProcessWithoutNullStreams;
      child.stdin.end();
    } catch {
      return resolve({ ok: false, error: "Claude Code ist nicht installiert." });
    }
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); resolve({ ok: false, error: "Claude hat zu lange gebraucht." }); }, timeLimitMs);
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", () => { clearTimeout(timer); resolve({ ok: false, error: "Claude Code ist nicht installiert." }); });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const json = JSON.parse(out);
        if (json.is_error || code !== 0) return resolve({ ok: false, error: String(json.result || err || "Fehler").slice(0, 300) });
        resolve({ ok: true, text: String(json.result || "") });
      } catch {
        resolve({ ok: false, error: (err || out || "Unbekannter Fehler").slice(0, 300) });
      }
    });
  });
}

// ---------- A conversation that stays open ----------
export type ConversationJob = {
  instructions: string;
  folder: string;
  tools: string[];        // built-in tools, e.g. ["Skill", "Read"]
  allowed: string[];      // what Claude may use without asking, e.g. ["mcp__ibis", "Skill"]
  mcpConfig: object;      // our own MCP server (and only that one)
  model?: string;
  onTurnEnd: (ok: boolean, error?: string) => void; // Claude is done with one message
  onExit: (error?: string) => void;                 // the program stopped
};

export type Conversation = { send: (text: string) => void; stop: () => void };

// Starts Claude in "stream-json" mode: we write one message per line into it, it writes one event per line back.
export function startConversation(job: ConversationJob): Conversation {
  const args = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    ...commonArgs(job.tools, job.allowed, job.folder, job.instructions),
    "--mcp-config", JSON.stringify(job.mcpConfig),
  ];
  if (job.model) args.push("--model", job.model);
  let child: ChildProcessWithoutNullStreams | null = null;
  let stopped = false, rest = "", errors = "";
  const exit = (error?: string) => { if (stopped) return; stopped = true; job.onExit(error); };
  try {
    child = spawn("claude", args, { cwd: job.folder, env: process.env }) as ChildProcessWithoutNullStreams;
  } catch {
    queueMicrotask(() => exit("Claude Code ist nicht installiert."));
    return { send: () => {}, stop: () => {} };
  }
  child.stdout.on("data", (chunk) => {
    rest += chunk;
    let i: number;
    while ((i = rest.indexOf("\n")) >= 0) {
      const line = rest.slice(0, i).trim();
      rest = rest.slice(i + 1);
      if (!line) continue;
      if (process.env.IBIS_CLAUDE_LOG) appendFile(process.env.IBIS_CLAUDE_LOG, line + "\n", () => {}); // for finding problems: every event of Claude
      try {
        const event = JSON.parse(line);
        if (event.type === "result") job.onTurnEnd(!event.is_error, event.is_error ? String(event.result || "Fehler").slice(0, 300) : undefined);
      } catch { /* not JSON: ignore */ }
    }
  });
  child.stderr.on("data", (d) => { errors = (errors + d).slice(-2000); });
  child.on("error", () => exit("Claude Code ist nicht installiert."));
  child.on("close", (code) => exit(code ? (errors.trim() || "Claude hat aufgehört.").slice(0, 300) : undefined));
  child.stdin.on("error", () => {}); // writing after the end must not crash the app
  return {
    send(text) {
      if (stopped || !child) return;
      child.stdin.write(JSON.stringify({ type: "user", message: { role: "user", content: text } }) + "\n");
    },
    stop() {
      if (!child || stopped) return;
      stopped = true;
      child.stdin.end();
      const c = child;
      setTimeout(() => c.kill(), 3000);
    },
  };
}

// Takes the first JSON object out of a text (Claude sometimes writes a sentence before it).
export function jsonFromText(text: string): Record<string, unknown> | null {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; }
}

// Check an SVG drawing before it goes into the app: no scripts, no links to the outside.
export function safeSvg(text: string | undefined): string | null {
  const match = /<svg[\s\S]*<\/svg>/i.exec(text || "");
  if (!match) return null;
  const svg = match[0];
  const forbidden = /<script|<foreignObject|<iframe|<image|\son\w+\s*=|javascript:|(?:href|src)\s*=\s*["'](?!#)|url\(\s*["']?(?!#)|@import/i;
  if (forbidden.test(svg) || svg.length > 60_000) return null;
  return svg;
}
