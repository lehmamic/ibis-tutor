// ibis/index.ts – Ibis for every kid: one IbisHost per kid, all sharing one MCP server.
//
//   user interface ──(window.ibis.ibisSay …)──▶ IbisHost ──(message)──▶ Claude Code
//         ▲                                        ▲                       │
//         └────────────(panel view, page)──────────┴──(MCP tools, HTTP)────┘
//
// See host.ts for how conversations ("episodes") are cut, and docs/architektur.md.

import { startConversation } from "../claude.ts";
import { claudeModel } from "../settings.ts";
import { kidExists } from "../storage.ts";
import { setEventSink } from "../learning.ts";
import { IbisServer } from "./server.ts";
import { IbisHost } from "./host.ts";
import type { IbisPage, IbisView } from "../../shared/types.ts";
import { KidError } from "../errors.ts";

const server = new IbisServer();
const hosts = new Map<string, IbisHost>(); // kid id → host
const starting = new Map<string, Promise<IbisHost>>(); // a host being made (two calls at once must get the same one)

type Screen = {
  push: (kidId: string, view: IbisView) => void;
  openPage: (kidId: string, page: IbisPage, focus?: string) => void;
  print: (html: string) => Promise<Buffer>;   // HTML → PDF (an invisible window in the engine room)
  openFile: (file: string) => void;
  news: () => void;                            // data changed: the screen loads again
  recheckClaude?: () => void;                      // Ibis did not answer or answers again: tools.ts checks
};
let screen: Screen = { push: () => {}, openPage: () => {}, print: async () => Buffer.from(""), openFile: () => {}, news: () => {} };
export function connectScreen(s: Screen): void { screen = s; }

// Events from goals.ts & co. go straight to Ibis when it is talking (else into events.jsonl).
setEventSink((kidId, text) => hosts.get(kidId)?.appEvent(text) ?? false);

export function host(kidId: string): Promise<IbisHost> {
  const ready = hosts.get(kidId);
  if (ready) return Promise.resolve(ready);
  let p = starting.get(kidId);
  if (!p) { p = makeHost(kidId).finally(() => starting.delete(kidId)); starting.set(kidId, p); }
  return p;
}

async function makeHost(kidId: string): Promise<IbisHost> {
  if (!(await kidExists(kidId))) throw new KidError("Kind nicht gefunden"); // e.g. a deleted profile: no new folder
  await server.start();
  const h = new IbisHost(kidId, {
    start: startConversation,
    push: (view) => screen.push(kidId, view),
    openPage: (page, focus) => screen.openPage(kidId, page, focus),
    print: (html) => screen.print(html),
    openFile: (file) => screen.openFile(file),
    news: () => screen.news(),
    recheckClaude: () => screen.recheckClaude?.(),
    server,
    get model() { return claudeModel(); }, // read at every new conversation: a change in the settings counts right away
  });
  hosts.set(kidId, h);
  return h;
}

// A deleted profile: its Ibis stops talking (also one that is still being made).
export function stop(kidId: string): void {
  hosts.get(kidId)?.close();
  hosts.delete(kidId);
  starting.get(kidId)?.then((h) => { h.close(); if (hosts.get(kidId) === h) hosts.delete(kidId); }, () => {});
}

// Claude Code was just installed or logged in: every Ibis may try again at once (not only after RETRY_AFTER_MS).
// Only the kid on screen gets a greeting now; the others start when their panel opens.
export function claudeReady(onScreen: string | null): void {
  for (const [kidId, h] of hosts) h.claudeBack(kidId === onScreen);
}

export function stopAll(): void {
  for (const h of hosts.values()) h.close();
  hosts.clear();
  starting.clear();
  server.stop();
}
