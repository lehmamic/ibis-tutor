// ibis/index.ts – Ibis for every kid: one IbisHost per kid, all sharing one MCP server.
//
//   user interface ──(window.ibis.ibisSay …)──▶ IbisHost ──(message)──▶ Claude Code
//         ▲                                        ▲                       │
//         └────────────(panel view, page)──────────┴──(MCP tools, HTTP)────┘
//
// See host.ts for how conversations ("episodes") are cut, and docs/architektur.md.

import { startConversation } from "../claude.ts";
import { setEventSink } from "../learning.ts";
import { IbisServer } from "./server.ts";
import { IbisHost } from "./host.ts";
import type { IbisPage, IbisView } from "../../shared/types.ts";

const server = new IbisServer();
const hosts = new Map<string, IbisHost>(); // kid id → host

type Screen = { push: (kidId: string, view: IbisView) => void; openPage: (kidId: string, page: IbisPage, focus?: string) => void };
let screen: Screen = { push: () => {}, openPage: () => {} };
export function connectScreen(s: Screen): void { screen = s; }

// Events from goals.ts & co. go straight to Ibis when it is talking (else into events.jsonl).
setEventSink((kidId, text) => hosts.get(kidId)?.appEvent(text) ?? false);

export async function host(kidId: string): Promise<IbisHost> {
  let h = hosts.get(kidId);
  if (h) return h;
  await server.start();
  h = new IbisHost(kidId, {
    start: startConversation,
    push: (view) => screen.push(kidId, view),
    openPage: (page, focus) => screen.openPage(kidId, page, focus),
    server,
    model: process.env.IBIS_TUTOR_MODEL || "sonnet",
  });
  await h.load();
  hosts.set(kidId, h);
  return h;
}

export function stopAll(): void {
  for (const h of hosts.values()) h.close();
  hosts.clear();
  server.stop();
}
