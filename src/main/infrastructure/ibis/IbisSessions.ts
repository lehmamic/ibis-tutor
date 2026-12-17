import type { IbisPageTarget, IbisTarget } from '../../../shared/contracts/inputs.ts';
import type { IbisView } from '../../../shared/views/ibis.ts';
import type { StartConversation } from '../../application/abstractions/IAgentConversations.ts';
import type { IbisEvent } from '../../application/abstractions/IIbisEvents.ts';
import type { IIbisSessions } from '../../application/abstractions/IIbisSessions.ts';
import { allHosts, type ConversationPorts, hostOf, IbisHost } from '../../application/conversation/IbisHost.ts';
import type { PracticeEpisode } from '../../application/conversation/PracticeEpisode.ts';
import type { TalkEpisode } from '../../application/conversation/TalkEpisode.ts';
import { KidError } from '../../domain/KidError.ts';
import { KID_NOT_FOUND } from '../../domain/kids/messages.ts';
import { whenPathReady } from '../claude/claude.ts';
import { claudeConversations } from '../claude/claudeConversations.ts';
import { setEventSink } from '../events/eventFile.ts';
import { kidExists } from '../persistence/storage.ts';
import { episodeFor, IbisServer, type RegisterTools } from './IbisServer.ts';
import { JobEpisode } from './JobEpisode.ts';

export type Screen = {
  push: (kidId: string, view: IbisView) => void;
  openPage: (kidId: string, page: IbisTarget, focus?: string, target?: IbisPageTarget) => void;
  recheckClaude: () => void;
};

export type HandOver = (kidId: string, events: IbisEvent[]) => Promise<void>;

const CONVERSATION_ENDED = 'This conversation has ended.';

export const JOB_TOOLS = ['mcp__ibis__find_representations', 'mcp__ibis__draw_representation'];

export class IbisSessions implements IIbisSessions {
  readonly #server: IbisServer;
  readonly #screen: Screen;
  readonly #handOver: HandOver;
  readonly #ports: ConversationPorts;
  readonly #start: StartConversation;
  // Why: two calls at once must get the same host.
  readonly #starting = new Map<string, Promise<IbisHost>>();

  constructor(
    tools: RegisterTools,
    screen: Screen,
    ports: ConversationPorts,
    handOver: HandOver = async () => {},
    start: StartConversation = claudeConversations(),
  ) {
    this.#server = new IbisServer(tools);
    this.#screen = screen;
    this.#ports = ports;
    this.#handOver = handOver;
    this.#start = start;
    setEventSink((kidId, text) => hostOf(kidId)?.appEvent(text) ?? false);
  }

  host(kidId: string): Promise<IbisHost> {
    const ready = hostOf(kidId);
    if (ready) return Promise.resolve(ready);
    let p = this.#starting.get(kidId);
    if (!p) {
      p = this.#makeHost(kidId).finally(() => this.#starting.delete(kidId));
      this.#starting.set(kidId, p);
    }
    return p;
  }

  async #makeHost(kidId: string): Promise<IbisHost> {
    // Why: a deleted profile must not get a new folder.
    if (!(await kidExists(kidId))) throw new KidError(KID_NOT_FOUND);
    await this.#server.start();
    await whenPathReady();
    const screen = this.#screen;
    return new IbisHost(kidId, {
      ...this.#ports,
      start: this.#start,
      push: (view) => screen.push(kidId, view),
      openPage: (page, focus, target) => screen.openPage(kidId, page, focus, target),
      recheckClaude: () => screen.recheckClaude(),
      handOver: (events) => this.#handOver(kidId, events),
      server: this.#server,
    });
  }

  talk(token: string, kidId: string): TalkEpisode {
    const episode = episodeFor(token);
    if (episode?.kind !== 'talk' || episode.kidId !== kidId) throw new Error(CONVERSATION_ENDED);
    return episode;
  }

  practice(token: string, kidId: string): PracticeEpisode {
    const episode = episodeFor(token);
    if (episode?.kind !== 'practice' || episode.kidId !== kidId) throw new Error(CONVERSATION_ENDED);
    return episode;
  }

  job(token: string, kidId: string): JobEpisode {
    const episode = episodeFor(token);
    if (episode?.kind !== 'job' || episode.kidId !== kidId) throw new Error(CONVERSATION_ENDED);
    return episode;
  }

  // Why the token ends with the call: a job that is over reaches no tool.
  async openJob(kidId: string, jobId: string): Promise<{ mcpConfig: object; tools: string[]; close: () => void }> {
    await this.#server.start();
    const episode = new JobEpisode(kidId, jobId);
    this.#server.add(episode);
    return { mcpConfig: this.#server.mcpConfig(episode), tools: JOB_TOOLS, close: () => this.#server.remove(episode) };
  }

  isLive(token: string | undefined, kidId: string): boolean {
    return token !== undefined && episodeFor(token)?.kidId === kidId;
  }

  // Why: a host that is still being made must stop too.
  stop(kidId: string): void {
    hostOf(kidId)?.close();
    this.#starting.get(kidId)?.then(
      (h) => h.close(),
      () => {},
    );
  }

  claudeReady(): void {
    for (const h of allHosts()) h.claudeBack();
  }

  stopAll(): void {
    for (const h of allHosts()) h.close();
    this.#starting.clear();
    this.#server.stop();
  }
}
