// claude.ts – This is where Claude Code works in the background.
//
// The app starts the program "claude" (Claude Code) for ONE clear task and waits for the answer.
// Like in Magpie there is no open chat that may do everything:
//  • every task has a fixed instruction (system prompt),
//  • Claude only gets the tools this task needs (often none at all),
//  • Claude only works inside the kid's folder.
// If Claude Code is not installed or not logged in, the app notices and keeps working without it.

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { ClaudeAnswer } from "../shared/types.ts";

type ClaudeJob = {
  instructions: string; // what Claude should do (system prompt)
  prompt: string;       // the actual question
  folder: string;       // where Claude may work
  tools?: string[];     // which tools Claude may use ([] = none)
  model?: string;       // e.g. "haiku" for quick answers
};

const TIME_LIMIT_MS = 120_000; // give up after 2 minutes

export function askClaude({ instructions, prompt, folder, tools = [], model }: ClaudeJob): Promise<ClaudeAnswer> {
  return new Promise((resolve) => {
    const args = [
      "-p", prompt,
      "--output-format", "json",
      "--system-prompt", instructions,
      "--tools", tools.join(","),     // "" = no tools at all
      "--no-session-persistence",      // keep nothing afterwards
      "--strict-mcp-config",           // no other MCP servers
    ];
    if (tools.length) args.push("--allowedTools", tools.join(","));
    if (model) args.push("--model", model);

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn("claude", args, { cwd: folder, env: process.env }) as ChildProcessWithoutNullStreams;
      child.stdin.end();
    } catch {
      return resolve({ ok: false, error: "Claude Code ist nicht installiert." });
    }
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); resolve({ ok: false, error: "Claude hat zu lange gebraucht." }); }, TIME_LIMIT_MS);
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
