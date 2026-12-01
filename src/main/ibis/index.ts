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

const server = new IbisServer();
const hosts = new Map<string, IbisHost>(); // kid id → host
const starting = new Map<string, Promise<IbisHost>>(); // a host being made (two calls at once must get the same one)

type Screen = {
  push: (kidId: string, view: IbisView) => void;
  openPage: (kidId: string, page: IbisPage, focus?: string) => void;
  print: (html: string) => Promise<Buffer>;   // HTML → PDF (an invisible window in the engine room)
  openFile: (file: string) => void;
  news: () => void;                            // data changed: the screen loads again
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

let generation = 0; // goes up with stopAll: a host that was still being made then is not kept

async function makeHost(kidId: string): Promise<IbisHost> {
  const born = generation;
  if (!(await kidExists(kidId))) throw new Error("Kind nicht gefunden"); // e.g. a deleted profile: no new folder
  await server.start();
  if (born !== generation) throw new Error("Ibis macht gerade Pause."); // stopAll ran in the meantime
  const h = new IbisHost(kidId, {
    start: startConversation,
    push: (view) => screen.push(kidId, view),
    openPage: (page, focus) => screen.openPage(kidId, page, focus),
    print: (html) => screen.print(html),
    openFile: (file) => screen.openFile(file),
    news: () => screen.news(),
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

// The app quits: true when a talk is still open and should write its journal note first.
export function needNotes(): boolean { return [...hosts.values()].some((h) => h.needsNote); }

// Lets every open talk write its note, then stops everything (see IbisHost.closeWithNote).
export async function stopAllWithNotes(): Promise<void> {
  await Promise.all([...hosts.values()].map((h) => h.closeWithNote().catch(() => {})));
  stopAll();
}

export function stopAll(): void {
  generation++;
  for (const h of hosts.values()) h.close();
  hosts.clear();
  starting.clear();
  server.stop();
}
