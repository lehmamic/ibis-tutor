// IbisSessions.ts – Ibis for every kid: one IbisHost per kid, all sharing one MCP server.
//
//   user interface ──(window.ibis.ibisSay …)──▶ IbisHost ──(message)──▶ Claude Code
//         ▲                                        ▲                       │
//         └────────────(panel view, page)──────────┴──(MCP tools, HTTP)────┘
//
// See host.ts for how conversations ("episodes") are cut, and docs/architecture.md. An MCP tool sends a request;
// its handler finds the episode again with talk() or practice() by the token the tool came with.

import type { IbisPage } from '../../../shared/contracts/inputs.ts';
import type { IbisView } from '../../../shared/views/ibis.ts';
import type { IIbisSessions } from '../../application/abstractions/IIbisSessions.ts';
import { KidError } from '../../domain/KidError.ts';
import { startConversation } from '../claude/claude.ts';
import { setEventSink } from '../events/eventFile.ts';
import { kidExists } from '../persistence/storage.ts';
import { claudeModel } from '../settings/settings.ts';
import { IbisHost } from './IbisHost.ts';
import { episodeFor, IbisServer, type RegisterTools } from './IbisServer.ts';
import type { PracticeEpisode } from './PracticeEpisode.ts';
import type { TalkEpisode } from './TalkEpisode.ts';

export type Screen = {
  push: (kidId: string, view: IbisView) => void;
  openPage: (kidId: string, page: IbisPage, focus?: string) => void;
  print: (html: string) => Promise<Buffer>; // HTML → PDF (an invisible window in the engine room)
  openFile: (file: string) => void;
  news: () => void; // data changed: the screen loads again
  recheckClaude: () => void; // Ibis did not answer or answers again: the setup checks
};

export class IbisSessions implements IIbisSessions {
  readonly #server: IbisServer;
  readonly #screen: Screen;
  readonly #hosts = new Map<string, IbisHost>(); // kid id → host
  readonly #starting = new Map<string, Promise<IbisHost>>(); // a host being made (two calls at once must get the same one)

  constructor(tools: RegisterTools, screen: Screen) {
    this.#server = new IbisServer(tools);
    this.#screen = screen;
    // Events the app writes go straight to Ibis when it is talking (else into events.jsonl).
    setEventSink((kidId, text) => this.#hosts.get(kidId)?.appEvent(text) ?? false);
  }

  host(kidId: string): Promise<IbisHost> {
    const ready = this.#hosts.get(kidId);
    if (ready) return Promise.resolve(ready);
    let p = this.#starting.get(kidId);
    if (!p) {
      p = this.#makeHost(kidId).finally(() => this.#starting.delete(kidId));
      this.#starting.set(kidId, p);
    }
    return p;
  }

  async #makeHost(kidId: string): Promise<IbisHost> {
    if (!(await kidExists(kidId))) throw new KidError('Kind nicht gefunden'); // e.g. a deleted profile: no new folder
    await this.#server.start();
    const screen = this.#screen;
    const h = new IbisHost(kidId, {
      start: startConversation,
      push: (view) => screen.push(kidId, view),
      openPage: (page, focus) => screen.openPage(kidId, page, focus),
      print: (html) => screen.print(html),
      openFile: (file) => screen.openFile(file),
      news: () => screen.news(),
      recheckClaude: () => screen.recheckClaude(),
      server: this.#server,
      get model() {
        return claudeModel();
      }, // read at every new conversation: a change in the settings counts right away
    });
    this.#hosts.set(kidId, h);
    return h;
  }

  talk(token: string, kidId: string): TalkEpisode {
    const episode = episodeFor(token);
    if (episode?.kind !== 'talk' || episode.kidId !== kidId) throw new Error('This conversation has ended.');
    return episode;
  }

  practice(token: string, kidId: string): PracticeEpisode {
    const episode = episodeFor(token);
    if (episode?.kind !== 'practice' || episode.kidId !== kidId) throw new Error('This conversation has ended.');
    return episode;
  }

  // A deleted profile: its Ibis stops talking (also one that is still being made).
  stop(kidId: string): void {
    this.#hosts.get(kidId)?.close();
    this.#hosts.delete(kidId);
    this.#starting.get(kidId)?.then(
      (h) => {
        h.close();
        if (this.#hosts.get(kidId) === h) this.#hosts.delete(kidId);
      },
      () => {},
    );
  }

  claudeReady(): void {
    for (const h of this.#hosts.values()) h.claudeBack();
  }

  stopAll(): void {
    for (const h of this.#hosts.values()) h.close();
    this.#hosts.clear();
    this.#starting.clear();
    this.#server.stop();
  }
}
