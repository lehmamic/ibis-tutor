// tools.ts – Is Claude Code there, and is it logged in? And if not: install it and log in, from the app.
//
// Ibis needs the program "claude" (Claude Code) on the computer, logged in with a Claude account.
// Without it the app still works, but Ibis is missing (chat, plan, practice with Ibis, reading material).
// So parents without a terminal can set it up:
//  - check():   `claude --version` and `claude auth status --json`. At start, after a failed talk, and on «Erneut prüfen».
//  - install(): the official installer from claude.ai (no Homebrew, no Node, no admin password).
//               It puts "claude" into ~/.local/bin. Only after the parents agreed in the window.
//  - login():   `claude auth login`. It opens the browser; after logging in there it finishes by itself.
//               If the browser does not come back, the parents paste the code from the page (sendCode).
//  - terminal(): the same command in the Terminal app, if something does not work inside the app (macOS only).
// The real programs are started by the engine (tools engine in index.ts). This file has the rules only,
// so the tests can use a fake engine.
//
// IBIS_TOOLS_FAKE=missing|loggedOut|ready shows a state without asking the real "claude" (screenshots, trying things out).

import os from "node:os";
import path from "node:path";
import type { ToolsJob, ToolsView } from "../shared/types.ts";
import { KidError } from "./errors.ts";

export type RunResult = { code: number | null; out: string; err: string; missing: boolean };
export type Running = { write(text: string): void; kill(): void };

// What the engine must do.
export interface ToolsEngine {
  platform: NodeJS.Platform;
  run(cmd: string, args: string[], timeoutMs: number): Promise<RunResult>;
  start(cmd: string, args: string[], on: { output(text: string): void; exit(code: number | null, missing: boolean): void }): Running;
  openUrl(url: string): void;
  openTerminal(command: string): Promise<void>;
  addToPath(folder: string): void;
}

export const CHECK_TIMEOUT_MS = 15_000;
export const JOB_TIMEOUT_MS = 10 * 60_000; // installing or logging in: give up after 10 minutes
const KEEP_OUTPUT = 3000; // characters of output the window shows

// The official installers (https://claude.com/claude-code).
export const INSTALL = {
  unix: "curl -fsSL https://claude.ai/install.sh | bash",
  windows: "irm https://claude.ai/install.ps1 | iex",
};
export const installCommand = (platform: NodeJS.Platform) => (platform === "win32" ? INSTALL.windows : INSTALL.unix);
const LOGIN_COMMAND = "claude auth login";

// Terminal colours and links (ESC [ … m, ESC ] 8 ; ; url ESC \) are not for the window.
// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r/g, "");

// The login page the login command prints. Only links to Anthropic's own pages count.
export function loginUrl(text: string): string | undefined {
  // eslint-disable-next-line no-control-regex
  for (const m of text.matchAll(/https:\/\/[^\s\x07\x1b"'<>]+/g)) {
    try {
      const host = new URL(m[0]).hostname;
      if (host === "claude.ai" || host === "claude.com" || host.endsWith(".anthropic.com")) return m[0];
    } catch { /* not a URL */ }
  }
  return undefined;
}

// The answer of `claude auth status --json`. null: the answer was not readable (an old Claude Code without this command).
export function readAuthStatus(out: string): { loggedIn: boolean; account?: string } | null {
  try {
    const json = JSON.parse(out.slice(out.indexOf("{")));
    if (typeof json?.loggedIn !== "boolean") return null;
    const account = typeof json.email === "string" ? json.email : json.authMethod === "api_key" || json.apiKeySource ? "API-Schlüssel" : undefined;
    return { loggedIn: json.loggedIn, account: json.loggedIn ? account?.slice(0, 80) : undefined };
  } catch { return null; }
}

export function createTools(engine: ToolsEngine, push: (view: ToolsView) => void, fake = process.env.IBIS_TOOLS_FAKE) {
  let claude: ToolsView["claude"] = { state: "checking" };
  let job: ToolsJob | null = null;
  let running: Running | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let checking: Promise<ToolsView> | null = null;
  const listeners: ((view: ToolsView) => void)[] = [];

  const view = (): ToolsView => ({
    claude, job,
    installCommand: installCommand(engine.platform),
    terminal: engine.platform === "darwin",
  });
  const changed = () => { const v = view(); push(v); for (const fn of listeners) fn(v); };

  async function checkNow(): Promise<ToolsView> {
    if (fake === "missing" || fake === "loggedOut" || fake === "ready") {
      claude = fake === "missing" ? { state: "missing" } : fake === "loggedOut" ? { state: "loggedOut", version: "2.0.0" } : { state: "ready", version: "2.0.0", account: "eltern@example.com" };
      changed();
      return view();
    }
    const version = await engine.run("claude", ["--version"], CHECK_TIMEOUT_MS);
    if (version.missing || version.code !== 0) {
      claude = { state: "missing", problem: version.missing ? undefined : (stripAnsi(version.err || version.out).trim().slice(0, 200) || "Claude Code startet nicht.") };
    } else {
      const v = /\d+\.\d+\.\d+\S*/.exec(version.out)?.[0];
      const status = await engine.run("claude", ["auth", "status", "--json"], CHECK_TIMEOUT_MS);
      const auth = readAuthStatus(status.out);
      // Without a readable answer we cannot tell: Ibis just tries (an old Claude Code may still be logged in).
      claude = !auth ? { state: "ready", version: v, loginUnknown: true }
        : auth.loggedIn ? { state: "ready", version: v, account: auth.account }
        : { state: "loggedOut", version: v };
    }
    changed();
    return view();
  }

  // Two checks at the same time share one.
  function check(): Promise<ToolsView> {
    if (!checking) checking = checkNow().finally(() => { checking = null; });
    return checking;
  }

  function finish(ok: boolean, error?: string) {
    if (timer) clearTimeout(timer);
    timer = null;
    running = null;
    if (job) job = { ...job, running: false, ok, error, codeWanted: false };
  }

  function startJob(kind: ToolsJob["kind"], cmd: string, args: string[], done: (code: number | null, missing: boolean) => Promise<{ ok: boolean; error?: string }>): ToolsView {
    if (running) throw new KidError("Es läuft schon eine Einrichtung. Warte, bis sie fertig ist.");
    job = { kind, running: true, output: "" };
    const handle = engine.start(cmd, args, {
      output(text) {
        if (!job || job.kind !== kind) return;
        const output = (job.output + stripAnsi(text)).slice(-KEEP_OUTPUT);
        const url = kind === "login" ? job.url ?? loginUrl(output) : undefined;
        job = { ...job, output, url, codeWanted: kind === "login" && /paste code/i.test(output) };
        changed();
      },
      async exit(code, missing) {
        if (running !== handle) return; // cancelled or timed out before
        running = null;
        const result = await done(code, missing);
        finish(result.ok, result.error);
        changed();
      },
    });
    running = handle;
    timer = setTimeout(() => {
      if (running !== handle) return;
      handle.kill();
      finish(false, "Das hat zu lange gedauert. Versuch es nochmals oder im Terminal.");
      changed();
    }, JOB_TIMEOUT_MS);
    timer.unref?.();
    changed();
    return view();
  }

  return {
    view,
    check,
    // Hears every new view (index.ts: when Claude becomes ready, Ibis starts again).
    onChange(fn: (view: ToolsView) => void) { listeners.push(fn); },

    install(): ToolsView {
      const [cmd, args] = engine.platform === "win32"
        ? ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", INSTALL.windows]]
        : ["/bin/bash", ["-c", INSTALL.unix]];
      return startJob("install", cmd as string, args as string[], async (code) => {
        engine.addToPath(path.join(os.homedir(), ".local", "bin")); // where the installer puts "claude"
        const after = await check();
        if (after.claude.state !== "missing") return { ok: true };
        return { ok: false, error: code === 0 ? "Die Installation lief durch, aber Claude Code ist nicht zu finden. Starte Ibis Tutor neu." : "Die Installation hat nicht geklappt. Ist der Computer mit dem Internet verbunden?" };
      });
    },

    login(): ToolsView {
      if (claude.state === "missing") throw new KidError("Zuerst Claude Code installieren.");
      return startJob("login", "claude", ["auth", "login"], async (code, missing) => {
        const after = await check();
        if (after.claude.state === "ready") return { ok: true };
        return { ok: false, error: missing ? "Claude Code ist nicht zu finden." : code === 0 ? "Die Anmeldung ist nicht angekommen. Versuch es nochmals." : "Die Anmeldung hat nicht geklappt. Versuch es nochmals." };
      });
    },

    // The code from the login page, when the browser could not come back to Claude Code by itself.
    sendCode(code: string): ToolsView {
      const clean = String(code ?? "").trim();
      if (!running || job?.kind !== "login") throw new KidError("Es läuft gerade keine Anmeldung.");
      if (!/^[\w\-#.~]{4,500}$/.test(clean)) throw new KidError("Der Code sieht nicht richtig aus. Kopiere ihn nochmals von der Seite.");
      running.write(clean + "\n");
      return view();
    },

    // Opens the login page again (only the link Claude Code printed, never one from the window).
    openLoginPage(): void {
      if (job?.kind !== "login" || !job.url) throw new KidError("Es gibt noch keinen Link zum Anmelden.");
      engine.openUrl(job.url);
    },

    cancel(): ToolsView {
      if (running) { running.kill(); finish(false, "Abgebrochen."); changed(); }
      return view();
    },

    // Install or log in in the Terminal app instead (macOS). Afterwards «Erneut prüfen» sees the result.
    async terminal(kind: ToolsJob["kind"]): Promise<ToolsView> {
      if (engine.platform !== "darwin") throw new KidError("Das geht nur auf dem Mac. Gib den Befehl selbst im Terminal ein.");
      await engine.openTerminal(kind === "install" ? INSTALL.unix : LOGIN_COMMAND);
      return view();
    },

    stop(): void { running?.kill(); running = null; if (timer) clearTimeout(timer); },
  };
}

export type Tools = ReturnType<typeof createTools>;
